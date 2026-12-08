import { connection } from "next/server";

/**
 * The deployment serving this request. Pages compare it with the deployment
 * they were loaded from (see DeploymentReloader), so they must request it
 * without the x-deployment-id header that would pin them to their own.
 */
export async function GET() {
  await connection();

  return Response.json(
    { deploymentId: process.env.NEXT_DEPLOYMENT_ID || null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
