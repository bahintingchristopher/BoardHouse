import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

export async function GET(request: Request) {
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request) {
  if (new URL(request.url).pathname.endsWith("/sign-up/email")) {
    return Response.json(
      { message: "Use the one-time admin setup page to create an account." },
      { status: 403 },
    );
  }

  return toNextJsHandler(getAuth()).POST(request);
}
