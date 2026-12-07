import { runAutomaticReviews } from "../lib/automatic-reviews";
import { runTvlMonitor, withMonitor } from "../lib/operator-monitor";

async function main() {
  try {
    const result = await withMonitor(async client => {
      const market = await runTvlMonitor(client);
      const automaticReview = await runAutomaticReviews(client);
      return { ...market, automaticReview };
    });
    console.log(JSON.stringify(result, null, 2));
    if (result.unavailable.length) process.exitCode = 2;
  } catch {
    console.error("Monitoring could not open or update the configured journal.");
    process.exitCode = 1;
  }
}

void main();
