import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

export async function POST(request: NextRequest) {
  try {
    const backendUrl = process.env.BACKEND_URL;
    const cookieStore = await cookies();
    const accessToken = cookieStore.get("accessToken")?.value;
    const refreshToken = cookieStore.get("refreshToken")?.value;
    const full = request.nextUrl.searchParams.get("full") ?? "";

    if (!backendUrl) {
      return NextResponse.json(
        { message: "Server configuration error" },
        { status: 500 }
      );
    }

    const syncUrl = `${backendUrl}/api/v1/transactions/sync${full ? "?full=true" : ""}`;

    let response = await fetch(syncUrl, {
      method: "POST",
      headers: { Cookie: `accessToken=${accessToken}` },
    });

    if (response.status === 403 && refreshToken) {
      const refreshResponse = await fetch(`${backendUrl}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { Cookie: `refreshToken=${refreshToken}` },
      });

      if (refreshResponse.ok) {
        const setCookieHeader = refreshResponse.headers.get("set-cookie");
        const newAccessToken = setCookieHeader?.match(/accessToken=([^;]+)/)?.[1];

        if (newAccessToken) {
          response = await fetch(syncUrl, {
            method: "POST",
            headers: { Cookie: `accessToken=${newAccessToken}` },
          });

          const data = await response.json();
          const nextResponse = NextResponse.json(data, { status: response.status });
          if (setCookieHeader) {
            setCookieHeader.split(/,(?=\s*\w+=)/).forEach((cookie) => {
              nextResponse.headers.append("set-cookie", cookie.trim());
            });
          }
          return nextResponse;
        }
      }
    }

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Transaction sync error:", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}
