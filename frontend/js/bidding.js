// Bidding on the auction details page: keeps the highest bid up to date,
// shows recent bids and submits new bids to /api/bids.
(function () {
    const params = new URLSearchParams(window.location.search);
    const auctionId = params.get('id');
    if (!auctionId || !/^[1-9]\d*$/.test(auctionId)) {
        return;
    }
    const REFRESH_MS = 5000;
    const bidState = document.getElementById('bid-state');
    const bidForm = document.getElementById('bid-form');
    const bidAmount = document.getElementById('bid-amount');
    const bidHint = document.getElementById('bid-hint');
    const bidSubmit = document.getElementById('bid-submit');
    const bidLogin = document.getElementById('bid-login');
    const bidFeedback = document.getElementById('bid-feedback');
    const bidHistory = document.getElementById('bid-history');
    const currentPrice = document.getElementById('current-price');
    const bidCount = document.getElementById('bid-count');
    let latestSnapshot = null;
    function formatPrice(price) {
        return `RM ${Number(price).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    function formatDate(dateValue) {
        return new Date(dateValue.replace(' ', 'T')).toLocaleString('en-MY', {
            dateStyle: 'medium',
            timeStyle: 'short',
        });
    }
    function showFeedback(message, type) {
        bidFeedback.textContent = message;
        bidFeedback.className = `bid-feedback ${type || ''}`.trim();
    }
    function setState(message, highlight) {
        bidState.textContent = message;
        bidState.classList.toggle('highlight', Boolean(highlight));
    }
    function renderHistory(bids) {
        bidHistory.replaceChildren();
        if (bids.length === 0) {
            const empty = document.createElement('li');
            empty.className = 'bid-history-empty';
            empty.textContent = 'No bids yet. Be the first to bid.';
            bidHistory.appendChild(empty);
            return;
        }
        bids.forEach((bid, index) => {
            const item = document.createElement('li');
            if (index === 0) {
                item.className = 'top';
            }
            const who = document.createElement('span');
            who.className = 'bid-who';
            who.textContent = bid.bidder;
            const amount = document.createElement('span');
            amount.className = 'bid-amount';
            amount.textContent = formatPrice(bid.bid_amount);
            item.append(who, amount);
            bidHistory.appendChild(item);
        });
    }
    function loginUrl() {
        const here =
            window.location.pathname.split('/').pop() + window.location.search;
        return `login.html?next=${encodeURIComponent(here)}`;
    }
    function render(snapshot) {
        latestSnapshot = snapshot; // Highest bid + bid count in the price card (shared with the details script)
        currentPrice.textContent = formatPrice(snapshot.current_price);
        bidCount.textContent = `${snapshot.bid_count} bid(s)`;
        renderHistory(snapshot.bids);
        bidForm.hidden = true;
        bidLogin.hidden = true;
        bidLogin.href = loginUrl();
        const viewer = snapshot.viewer;
        if (snapshot.state === 'upcoming') {
            setState(`Bidding opens ${formatDate(snapshot.start_time)}.`);
            return;
        }
        if (snapshot.state !== 'open') {
            if (snapshot.highest_bidder) {
                setState(
                    `This auction has ended. Winning bid: ${formatPrice(snapshot.current_price)} by ${snapshot.highest_bidder}.`,
                );
            } else {
                setState('This auction has ended with no bids.');
            }
            return;
        }
        if (!viewer.logged_in) {
            setState('Log in to place a bid on this item.');
            bidLogin.hidden = false;
            return;
        }
        if (viewer.is_seller) {
            setState('This is your auction, so you cannot bid on it.');
            return;
        }
        if (viewer.is_highest_bidder) {
            setState('You are the highest bidder.', true);
            return;
        }
        setState('');
        bidForm.hidden = false;
        const minimum = formatPrice(snapshot.min_next_bid);
        bidHint.textContent =
            snapshot.bid_count === 0
                ? `Minimum bid: ${minimum} (the starting price).`
                : `Minimum bid: ${minimum}.`;
        bidAmount.min = snapshot.min_next_bid;
    }
    async function refresh() {
        try {
            const response = await fetch(
                `/api/bids/auction/${encodeURIComponent(auctionId)}`,
                { credentials: 'same-origin' },
            );
            if (!response.ok) {
                return;
            }
            render(await response.json());
        } catch (error) {
            console.error('Bid refresh error:', error);
        }
    }
    bidForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        showFeedback('', '');
        const amountText = bidAmount.value.trim();
        if (
            !/^\d{1,8}(\.\d{1,2})?$/.test(amountText) ||
            Number(amountText) <= 0
        ) {
            showFeedback(
                'Enter a valid amount with at most two decimal places.',
                'error',
            );
            return;
        }
        if (
            latestSnapshot &&
            Number(amountText) < Number(latestSnapshot.min_next_bid)
        ) {
            showFeedback(
                `Your bid must be at least ${formatPrice(latestSnapshot.min_next_bid)}.`,
                'error',
            );
            return;
        }
        bidSubmit.disabled = true;
        bidSubmit.textContent = 'Placing bid...';
        try {
            const response = await fetch('/api/bids', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({
                    auction_id: Number(auctionId),
                    bid_amount: amountText,
                }),
            });
            const data = await response.json();
            if (response.status === 401) {
                window.location.href = loginUrl();
                return;
            }
            if (!response.ok) {
                showFeedback(
                    data.error || 'Unable to place your bid.',
                    'error',
                );
            } else {
                bidAmount.value = '';
                showFeedback(
                    `Bid placed: ${formatPrice(data.bid_amount)}`,
                    'success',
                );
            } // Success or rejection, show the latest highest bid straight away.
            await refresh();
        } catch (error) {
            console.error('Place bid error:', error);
            showFeedback(
                'Could not reach the server. Please try again.',
                'error',
            );
        } finally {
            bidSubmit.disabled = false;
            bidSubmit.textContent = 'Place Bid';
        }
    });
    refresh();
    setInterval(() => {
        if (!document.hidden) {
            refresh();
        }
    }, REFRESH_MS);
})();
