const express = require('express');
const pool = require('../config/db');
const requireAuth = require('../middleware/requireAuth');
const { nowInAppTz } = require('../utils/time');

const router = express.Router();

const AMOUNT_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

// Thrown inside the bid transaction to reject a bid with a specific message.
class BidRejected extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// DECIMAL values come back from MySQL as strings; compare them as whole cents
// so floating point never decides who is the highest bidder.
function toCents(value) {
  return Math.round(Number(value) * 100);
}

function centsToAmount(cents) {
  return (cents / 100).toFixed(2);
}

function getAuctionState(auction, now) {
  if (auction.status !== 'active') return 'closed';
  if (now < auction.start_time) return 'upcoming';
  if (now >= auction.end_time) return 'ended';
  return 'open';
}

// POST /api/bids   body: { auction_id, bid_amount }
router.post('/', requireAuth, async (req, res) => {
  const { auction_id: rawAuctionId, bid_amount: rawAmount } = req.body || {};

  const auctionId = Number(rawAuctionId);

  if (!Number.isInteger(auctionId) || auctionId <= 0) {
    return res.status(400).json({ error: 'Invalid auction ID.' });
  }

  if (typeof rawAmount !== 'string' && typeof rawAmount !== 'number') {
    return res.status(400).json({ error: 'Please enter a valid bid amount.' });
  }

  const amountText = String(rawAmount).trim();

  if (!AMOUNT_PATTERN.test(amountText) || toCents(amountText) <= 0) {
    return res.status(400).json({
      error:
        'Bid must be a positive amount with at most two decimal places (max RM 99,999,999.99).',
    });
  }

  const bidCents = toCents(amountText);
  const bidderId = req.session.userId;
  let connection;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Lock the auction row so two simultaneous bids are checked one after the
    // other and cannot both beat the same "current highest bid".
    const [auctions] = await connection.execute(
      `SELECT auction_id, seller_id, starting_price, start_time, end_time, status
       FROM auctions
       WHERE auction_id = ?
       FOR UPDATE`,
      [auctionId]
    );

    if (auctions.length === 0) {
      throw new BidRejected(404, 'Auction not found.');
    }

    const auction = auctions[0];
    const state = getAuctionState(auction, nowInAppTz());

    if (auction.seller_id === bidderId) {
      throw new BidRejected(403, 'You cannot bid on your own auction.');
    }

    if (state === 'upcoming') {
      throw new BidRejected(409, 'Bidding has not started for this auction yet.');
    }

    if (state === 'ended' || state === 'closed') {
      throw new BidRejected(409, 'This auction has ended and is no longer accepting bids.');
    }

    const [topBids] = await connection.execute(
      `SELECT bidder_id, bid_amount
       FROM bids
       WHERE auction_id = ?
       ORDER BY bid_amount DESC, bid_id ASC
       LIMIT 1`,
      [auctionId]
    );

    const topBid = topBids[0];

    if (topBid) {
      if (topBid.bidder_id === bidderId) {
        throw new BidRejected(409, 'You are already the highest bidder.');
      }

      if (bidCents <= toCents(topBid.bid_amount)) {
        throw new BidRejected(
          409,
          `Your bid must be higher than the current highest bid (RM ${Number(
            topBid.bid_amount
          ).toFixed(2)}).`
        );
      }
    } else if (bidCents < toCents(auction.starting_price)) {
      throw new BidRejected(
        409,
        `Your bid must be at least the starting price (RM ${Number(
          auction.starting_price
        ).toFixed(2)}).`
      );
    }

    const [result] = await connection.execute(
      'INSERT INTO bids (auction_id, bidder_id, bid_amount) VALUES (?, ?, ?)',
      [auctionId, bidderId, centsToAmount(bidCents)]
    );

    await connection.commit();

    return res.status(201).json({
      message: 'Your bid was placed successfully.',
      bid_id: result.insertId,
      auction_id: auctionId,
      bid_amount: centsToAmount(bidCents),
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('Bid rollback error:', rollbackError);
      }
    }

    if (error instanceof BidRejected) {
      return res.status(error.status).json({ error: error.message });
    }

    console.error('Place bid error:', error);

    return res.status(500).json({
      error: 'An error occurred while placing your bid.',
    });
  } finally {
    if (connection) connection.release();
  }
});

// GET /api/bids/auction/:id - live bidding snapshot (public; used to refresh the highest bid)
router.get('/auction/:id', async (req, res) => {
  try {
    const auctionId = Number(req.params.id);

    if (!Number.isInteger(auctionId) || auctionId <= 0) {
      return res.status(400).json({ error: 'Invalid auction ID.' });
    }

    const [auctions] = await pool.execute(
      `SELECT auction_id, seller_id, starting_price, start_time, end_time, status
       FROM auctions
       WHERE auction_id = ?`,
      [auctionId]
    );

    if (auctions.length === 0) {
      return res.status(404).json({ error: 'Auction not found.' });
    }

    const auction = auctions[0];

    const [recentBids] = await pool.execute(
      `SELECT b.bid_id, b.bid_amount, b.created_at, b.bidder_id, u.username AS bidder
       FROM bids b
       JOIN users u ON u.user_id = b.bidder_id
       WHERE b.auction_id = ?
       ORDER BY b.bid_amount DESC, b.bid_id ASC
       LIMIT 10`,
      [auctionId]
    );

    const [[{ bid_count: bidCount }]] = await pool.execute(
      'SELECT COUNT(*) AS bid_count FROM bids WHERE auction_id = ?',
      [auctionId]
    );

    const highest = recentBids[0] || null;
    const currentCents = highest
      ? toCents(highest.bid_amount)
      : toCents(auction.starting_price);

    const viewerId = req.session.userId || null;
    const state = getAuctionState(auction, nowInAppTz());

    return res.status(200).json({
      auction_id: auction.auction_id,
      state,
      starting_price: centsToAmount(toCents(auction.starting_price)),
      current_price: centsToAmount(currentCents),
      highest_bidder: highest ? highest.bidder : null,
      bid_count: Number(bidCount),
      // Smallest amount that would currently be accepted.
      min_next_bid: highest
        ? centsToAmount(currentCents + 1)
        : centsToAmount(toCents(auction.starting_price)),
      start_time: auction.start_time,
      end_time: auction.end_time,
      viewer: {
        logged_in: viewerId !== null,
        is_seller: viewerId !== null && viewerId === auction.seller_id,
        is_highest_bidder:
          viewerId !== null && highest !== null && highest.bidder_id === viewerId,
      },
      bids: recentBids.map((bid) => ({
        bid_id: bid.bid_id,
        bidder: bid.bidder,
        bid_amount: centsToAmount(toCents(bid.bid_amount)),
        created_at: bid.created_at,
      })),
    });
  } catch (error) {
    console.error('Bid snapshot error:', error);

    return res.status(500).json({
      error: 'An error occurred while retrieving bids.',
    });
  }
});

module.exports = router;
