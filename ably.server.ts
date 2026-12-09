import { Rest } from "ably";

/**
 * Sends a message to the user's open pages, which get it through useChannel.
 * They only miss an update if it fails, so it logs the error instead of
 * throwing it.
 */
export async function publishToUser(
  userId: string,
  message: { name?: string; data: unknown },
) {
  try {
    await new Rest({ key: process.env.ABLY_API_KEY }).channels
      .get(`GraphQL:${userId}`)
      .publish(message);
  } catch (error) {
    console.error(error);
  }
}
