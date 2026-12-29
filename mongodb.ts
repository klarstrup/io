// This approach is taken from https://github.com/vercel/next.js/tree/canary/examples/with-mongodb
import { MongoClient, type MongoClientOptions } from "mongodb";

const uri = process.env.MONGODB_URI
  ? `mongodb://${
      process.env.MONGODB_USERNAME && process.env.MONGODB_PASSWORD
        ? `${process.env.MONGODB_USERNAME}:${process.env.MONGODB_PASSWORD}@`
        : ""
    }${process.env.MONGODB_URI}`
  : "mongodb://127.0.0.1:27017/test";

if (!uri) {
  throw new Error(
    "Please define the MONGODB_URI environment variable inside .env.local",
  );
}
const options: MongoClientOptions = {
  appName: "io",
  // The diary asks for 18 things at once. A server that's just woken up has few
  // connections open, and with the driver's two at a time it opens the rest in
  // rounds of a handshake each, while what's asked for waits in line
  maxConnecting: 20,
};

let client: MongoClient;
if (process.env.NODE_ENV === "development") {
  // In development mode, use a global variable so that the value
  // is preserved across module reloads caused by HMR (Hot Module Replacement).
  client = global._mongoClient ||= new MongoClient(uri, options);
} else {
  // In production mode, it's best to not use a global variable.
  client = new MongoClient(uri, options);
}

// When the first connection attempt fails (e.g. a function instance was suspended
// while connecting), the driver closes the topology but keeps it on the client, and
// operations only reconnect a client that has no topology. Every later query then
// fails with MongoTopologyClosedError until the process restarts. Dropping the closed
// topology makes the next query connect again. client.close() clears the topology
// itself before closing it, so this never reopens a deliberately closed client.
client.on("topologyClosed", () => {
  const internal = client as unknown as { topology?: { isDestroyed(): boolean } };
  if (internal.topology?.isDestroyed()) internal.topology = undefined;
});

// Export a module-scoped MongoClient. By doing this in a
// separate module, the client can be shared across functions.
export { client as mongoClient };
