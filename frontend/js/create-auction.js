
const form = document.getElementById('create-auction-form');
const formMessage = document.getElementById('form-message');
const submitButton = document.getElementById('submit-button');

function showMessage(message, type) {
    formMessage.textContent = message;
    formMessage.className = `form-message ${type}`;
}

function validateSchedule(startTime, endTime) {
    if (!startTime || !endTime) {
        return 'Please provide both auction dates.';
    }

    const startDate = new Date(startTime);
    const endDate = new Date(endTime);

    if (
        Number.isNaN(startDate.getTime()) ||
        Number.isNaN(endDate.getTime())
    ) {
        return 'Please provide valid start and end dates.';
    }

    if (endDate <= startDate) {
        return 'The end date must be later than the start date.';
    }

    return null;
}

function validatePrice(price) {
    const priceValue = Number(price);

    if (
        !/^\d{1,8}(\.\d{1,2})?$/.test(price) ||
        !Number.isFinite(priceValue) ||
        priceValue <= 0
    ) {
        return 'Please enter a valid starting price greater than RM 0.00.';
    }

    return null;
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();

    formMessage.className = 'form-message';
    formMessage.textContent = '';

    const formData = new FormData(form);

    const auction = {
        title: formData.get('title').trim(),
        description: formData.get('description').trim(),
        category: formData.get('category'),
        starting_price: formData.get('starting_price'),
        start_time: formData.get('start_time'),
        end_time: formData.get('end_time')
    };

    if (!auction.title) {
        showMessage('Please enter a product title.', 'error');
        return;
    }

    if (auction.title.length < 3 || auction.title.length > 150) {
        showMessage('Title must contain between 3 and 150 characters.', 'error');
        return;
    }

    if (auction.description.length > 2000) {
        showMessage('Description cannot exceed 2,000 characters.', 'error');
        return;
    }

    const priceError = validatePrice(auction.starting_price);

    if (priceError) {
        showMessage(priceError, 'error');
        return;
    }

    const scheduleError = validateSchedule(
        auction.start_time,
        auction.end_time
    );

    if (scheduleError) {
        showMessage(scheduleError, 'error');
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Creating...';

    try {
        const response = await fetch('/api/auctions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify(auction)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Unable to create auction.');
        }

        showMessage('Auction created successfully!', 'success');

        window.location.href =
            `auction-details.html?id=${encodeURIComponent(data.auction_id)}`;

    } catch (error) {
        showMessage(error.message, 'error');
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Create Auction';
    }
});
