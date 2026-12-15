const detailsMessage = document.getElementById('details-message');
const auctionDetails = document.getElementById('auction-details');

const params = new URLSearchParams(window.location.search);
const auctionId = params.get('id');

function formatPrice(price) {
    return `RM ${Number(price).toLocaleString('en-MY', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function formatDate(dateValue) {
    const date = new Date(dateValue.replace(' ', 'T'));

    return date.toLocaleString('en-MY', {
        dateStyle: 'medium',
        timeStyle: 'short'
    });
}

function displayAuction(auction) {
    const imageContainer = document.querySelector('.details-image');

    if (auction.image_path) {
        const image = document.createElement('img');
        image.src = auction.image_path;
        image.alt = auction.title;
        imageContainer.replaceChildren(image);
    } else {
        const placeholder = document.createElement('span');
        placeholder.textContent = 'No product image available';
        imageContainer.replaceChildren(placeholder);
    }

    document.getElementById('auction-title').textContent =
        auction.title;

    document.getElementById('auction-category').textContent =
        auction.category || 'Uncategorized';

    document.getElementById('auction-description').textContent =
        auction.description || 'No description available.';

    document.getElementById('current-price').textContent =
        formatPrice(auction.current_price);

    document.getElementById('starting-price').textContent =
        formatPrice(auction.starting_price);

    document.getElementById('bid-count').textContent =
        `${auction.bid_count} bid(s)`;

    document.getElementById('seller-name').textContent =
        auction.seller;

    document.getElementById('start-time').textContent =
        formatDate(auction.start_time);

    document.getElementById('end-time').textContent =
        formatDate(auction.end_time);

    document.getElementById('auction-status').textContent =
        auction.effective_status.charAt(0).toUpperCase() +
        auction.effective_status.slice(1);

    detailsMessage.textContent = '';
    auctionDetails.hidden = false;
}

async function loadAuctionDetails() {
    if (!auctionId || !/^[1-9]\d*$/.test(auctionId)) {
        detailsMessage.textContent = 'Invalid auction ID.';
        return;
    }

    try {
        const response = await fetch(
            `/api/auctions/${encodeURIComponent(auctionId)}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || 'Unable to load auction details.'
            );
        }

        displayAuction(data.auction);
    } catch (error) {
        detailsMessage.textContent = error.message;
        console.error('Auction details error:', error);
    }
}

loadAuctionDetails();
