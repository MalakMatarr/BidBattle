const express = require('express');
const pool = require('../config/db');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');

const router = express.Router();
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads'));
  },
  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error('Only JPEG, PNG and WebP images are allowed.'));
    }

    cb(null, true);
  },
});

router.get('/', async (req, res) => {
  try {
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const limit = req.query.limit === undefined ? 10 : Number(req.query.limit);
    const { search, category, maxPrice } = req.query;

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 50
    ) {
      return res.status(400).json({
        error: 'Invalid pagination parameters.',
      });
    }

    if (
      search !== undefined &&
      (typeof search !== 'string' || search.trim().length > 100)
    ) {
      return res.status(400).json({
        error: 'Invalid search parameter.',
      });
    }

    if (
      category !== undefined &&
      (typeof category !== 'string' || category.trim().length > 50)
    ) {
      return res.status(400).json({
        error: 'Invalid category parameter.',
      });
    }

    if (
      maxPrice !== undefined &&
      (
        !/^\d+(\.\d{1,2})?$/.test(maxPrice) ||
        !Number.isFinite(Number(maxPrice)) ||
        Number(maxPrice) > 99999999.99
      )
    ) {
      return res.status(400).json({
        error: 'Invalid maximum price.',
      });
    }

    const conditions = [];
    const filterParams = [];

    if (search && search.trim()) {
      conditions.push('a.title LIKE ?');
      filterParams.push(`%${search.trim()}%`);
    }

    if (category && category.trim()) {
      conditions.push('a.category = ?');
      filterParams.push(category.trim());
    }

    if (maxPrice !== undefined) {
      conditions.push(`
        COALESCE(
          (SELECT MAX(b.bid_amount)
           FROM bids b
           WHERE b.auction_id = a.auction_id),
          a.starting_price
        ) <= ?
      `);
      filterParams.push(maxPrice);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(' AND ')}`
      : '';

    const offset = (page - 1) * limit;

    const [auctions] = await pool.execute(
      `SELECT
        a.auction_id,
        a.title,
        a.description,
        a.category,
        a.starting_price,
        a.start_time,
        a.end_time,
        a.image_path,
        a.status,
        CASE
            WHEN a.status <> 'active' THEN a.status
            WHEN DATE_ADD(UTC_TIMESTAMP(), INTERVAL 8 HOUR) < a.start_time
                THEN 'upcoming'
            WHEN DATE_ADD(UTC_TIMESTAMP(), INTERVAL 8 HOUR) < a.end_time
                THEN 'active'
            ELSE 'ended'
        END AS effective_status,
        a.created_at,
        u.username AS seller,
        COALESCE(
          (SELECT MAX(b.bid_amount)
           FROM bids b
           WHERE b.auction_id = a.auction_id),
          a.starting_price
        ) AS current_price,
        (SELECT COUNT(*)
         FROM bids b
         WHERE b.auction_id = a.auction_id) AS bid_count
       FROM auctions a
       JOIN users u ON a.seller_id = u.user_id
       ${whereClause}
       ORDER BY a.created_at DESC
       LIMIT ? OFFSET ?`,
      [...filterParams, limit, offset]
    );

    const [[{ total }]] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM auctions a
       ${whereClause}`,
      filterParams
    );

    const [categoryRows] = await pool.execute(
      `SELECT DISTINCT category
       FROM auctions
       WHERE category IS NOT NULL
         AND TRIM(category) <> ''
       ORDER BY category`
    );


    return res.status(200).json({
      page,
      limit,
      total: Number(total),
      count: auctions.length,
      totalPages: Math.ceil(Number(total) / limit),
      categories: categoryRows.map(row => row.category),
      auctions,
    });
    } catch (error) {
      console.error('Get auctions error:', error);

      return res.status(500).json({
        error: 'An error occurred while retrieving auctions.',
      });
    }
});


router.get('/:id', async (req, res) => {
  try {
    const auctionId = Number(req.params.id);

    if (!Number.isInteger(auctionId) || auctionId <= 0) {
      return res.status(400).json({
        error: 'Invalid auction ID.',
      });
    }

    const [auctions] = await pool.execute(
      `SELECT
        a.auction_id,
        a.title,
        a.description,
        a.category,
        a.starting_price,
        a.start_time,
        a.end_time,
        a.image_path,
        a.status,
        CASE
          WHEN a.status <> 'active' THEN a.status
          WHEN DATE_ADD(UTC_TIMESTAMP(), INTERVAL 8 HOUR) < a.start_time
            THEN 'upcoming'
          WHEN DATE_ADD(UTC_TIMESTAMP(), INTERVAL 8 HOUR) < a.end_time
            THEN 'active'
          ELSE 'ended'
        END AS effective_status,
        a.created_at,
        u.username AS seller,
        COALESCE(
          (SELECT MAX(b.bid_amount)
           FROM bids b
           WHERE b.auction_id = a.auction_id),
          a.starting_price
        ) AS current_price,
        (SELECT COUNT(*)
         FROM bids b
         WHERE b.auction_id = a.auction_id) AS bid_count
       FROM auctions a
       JOIN users u ON a.seller_id = u.user_id
       WHERE a.auction_id = ?`,
      [auctionId]
    );

    if (auctions.length === 0) {
      return res.status(404).json({
        error: 'Auction not found.',
      });
    }

    return res.status(200).json({
      auction: auctions[0],
    });
  } catch (error) {
    console.error('Get auction details error:', error);

    return res.status(500).json({
      error: 'An error occurred while retrieving auction details.',
    });
  }
});

router.post('/', upload.single('image'), async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      starting_price,
      start_time,
      end_time,
    } = req.body;

    if (
      typeof title !== 'string' ||
      !title.trim() ||
      starting_price === undefined ||
      !start_time ||
      !end_time
    ) {
      return res.status(400).json({
        error: 'Title, starting price, start time and end time are required.',
      });
    }

    const cleanTitle = title.trim();

    if (cleanTitle.length < 3 || cleanTitle.length > 150) {
      return res.status(400).json({
        error: 'Title must contain between 3 and 150 characters.',
      });
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== 'string'
    ) {
      return res.status(400).json({
        error: 'Description must be text.',
      });
    }

    if (description && description.trim().length > 2000) {
      return res.status(400).json({
        error: 'Description must not exceed 2000 characters.',
      });
    }

    if (
      category !== undefined &&
      category !== null &&
      (typeof category !== 'string' || category.trim().length > 50)
    ) {
      return res.status(400).json({
        error: 'Category must be text with a maximum of 50 characters.',
      });
    }

    const pricePattern = /^\d{1,8}(\.\d{1,2})?$/;

    if (
      typeof starting_price !== 'string' &&
      typeof starting_price !== 'number'
    ) {
      return res.status(400).json({
        error: 'Starting price must be a valid positive amount.',
      });
    }

    const priceText = String(starting_price);

    if (!pricePattern.test(priceText) || Number(priceText) <= 0) {
      return res.status(400).json({
        error: 'Starting price must be positive and have at most two decimal places.',
      });
    }

    const isValidDate = (value) => {
      if (typeof value !== 'string') {
        return false;
      }

      const match = value.match(
        /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/
      );

      if (!match) {
        return false;
      }

      const [, year, month, day, hour, minute, second = '0'] = match;

      const date = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
        Number(second)
      );

      return (
        date.getFullYear() === Number(year) &&
        date.getMonth() === Number(month) - 1 &&
        date.getDate() === Number(day) &&
        date.getHours() === Number(hour) &&
        date.getMinutes() === Number(minute) &&
        date.getSeconds() === Number(second)
      );
    };

    if (!isValidDate(start_time) || !isValidDate(end_time)) {
      return res.status(400).json({
        error: 'Please provide valid start and end dates.',
      });
    }

    // Compare normalized datetime-local values without depending on server timezone.
    if (end_time <= start_time) {
      return res.status(400).json({
        error: 'End time must be later than start time.',
      });
    }

    const startDate = start_time.replace('T', ' ');
    const endDate = end_time.replace('T', ' ');

    if (!req.session.userId) {
      return res.status(401).json({
        error: 'You must be logged in to create an auction.',
      });
    }

    const sellerId = req.session.userId;

    const [result] = await pool.execute(
      `INSERT INTO auctions
       (seller_id, title, description, category, starting_price, start_time, end_time, image_path)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sellerId,
        cleanTitle,
        description?.trim() || null,
        category?.trim() || null,
        priceText,
        startDate,
        endDate,
        req.file ? `/uploads/${req.file.filename}` : null,
      ]
    );

    return res.status(201).json({
      message: 'Auction created successfully.',
      auction_id: result.insertId,
    });
  } catch (error) {
    console.error('Create auction error:', error);

    return res.status(500).json({
      error: 'An error occurred while creating the auction.',
    });
  }
});

module.exports = router;