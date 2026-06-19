const Stripe = require('stripe');
const stripe = new Stripe('sk_test_51TFyG9Hzyp1GTXixPr2vVJERsygT37SMqPRz7KglXu2bntCKWZSDMxGp5ArKCyQ0t0MEUZHCoZDTXkAccSwW0rVz00ikV92OTL');

async function main() {
  try {
    console.log('Searching for existing product...');
    const products = await stripe.products.list({ limit: 100 });
    let product = products.data.find(p => p.name === 'MatBoss Enrollment Engine - EU');
    
    if (!product) {
      console.log('Product not found. Creating a new one...');
      product = await stripe.products.create({
        name: 'MatBoss Enrollment Engine - EU',
        description: 'MatBoss Enrollment Engine subscription for the European market',
      });
      console.log('Created product:', product.id);
    } else {
      console.log('Found existing product:', product.id);
    }

    console.log('Creating recurring monthly price of 197 EUR...');
    const price = await stripe.prices.create({
      product: product.id,
      unit_amount: 19700, // 197.00 EUR in cents
      currency: 'eur',
      recurring: {
        interval: 'month',
      },
    });

    console.log('Success! Price created:');
    console.log(`STRIPE_EU_MONTHLY_PRICE_ID=${price.id}`);
  } catch (err) {
    console.error('Error during Stripe resource creation:', err);
  }
}

main();
