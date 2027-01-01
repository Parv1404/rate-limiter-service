import axios from 'axios';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function testConcurrency() {
  const client_key = 'user_456';
  const client_tier = 'free';
  const numRequests = 50; // way more than capacity

  const requests = Array.from({ length: numRequests }, () =>
    axios.post('http://localhost:3000/api/limiter', {
      client_key,
      client_tier,
    }, {
      headers: {
        'x-api-key': "your-api-key",
      },
      validateStatus: () => true, // don't throw on 429, we want to inspect it
    })
  );

  const results = await Promise.all(requests);

  const allowed = results.filter(r => r.status === 200 && r.data === 'ALLOW').length;
  const denied = results.filter(r => r.status === 429).length;
  const errored = results.filter(r => r.status === 500).length;

  console.log(`Allowed: ${allowed}, Denied: ${denied}, Errored: ${errored}`);

  const expectedBurstSize = 20; // This should match the burst size configured in your rate limiter

  // Correctness check: allowed should NEVER exceed capacity (+ maybe 1 refill tick)
  if (allowed > expectedBurstSize) {
    console.error(`❌ RACE CONDITION: ${allowed} requests allowed, but bucket capacity is ${expectedBurstSize}`);
  } else {
    console.log(`✅ Correct: ${allowed} allowed, within capacity of ${expectedBurstSize}`);
  }
}

// Run multiple times in a row since races are often intermittent
async function runMultipleRounds(rounds = 10) {
  for (let i = 0; i < rounds; i++) {
    console.log(`\n--- Round ${i + 1} ---`);
    await testConcurrency();

    await sleep(7000); // wait a bit before next round
  }
}

runMultipleRounds();