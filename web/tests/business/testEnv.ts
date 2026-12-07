if (!process.env.PAYLOAD_SECRET) {
  process.env.PAYLOAD_SECRET = "test-only-payload-secret-not-for-production";
}
