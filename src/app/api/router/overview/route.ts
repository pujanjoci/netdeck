import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import {
  getConnectedDevices,
  getInterfaceStats,
  getRouterStatus,
  RouterError,
} from "@/lib/router-client";
import {
  getSessionLatencyHistory,
  getSessionRouterMeta,
  getSessionRouterProfile,
} from "@/lib/router-session";

export async function GET(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const sid = auth.session.sid;
  const profile = getSessionRouterProfile(sid);
  const meta = getSessionRouterMeta(sid);
  const history = getSessionLatencyHistory(sid);
  const latestSample = history.length > 0 ? history[history.length - 1] : null;

  if (!profile) {
    return NextResponse.json({
      connected: false,
      meta,
      routerOnline: false,
      status: null,
      devices: [],
      stats: null,
      latestSample: null,
      history: [],
    });
  }

  try {
    const [status, devices, stats] = await Promise.all([
      getRouterStatus(profile),
      getConnectedDevices(profile),
      getInterfaceStats(profile),
    ]);

    return NextResponse.json({
      connected: true,
      meta,
      routerOnline: true,
      status,
      devices,
      stats,
      latestSample,
      history,
    });
  } catch (err) {
    const message =
      err instanceof RouterError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Router unreachable";

    return NextResponse.json({
      connected: true,
      meta,
      routerOnline: false,
      error: message,
      status: null,
      devices: [],
      stats: null,
      latestSample,
      history,
    });
  }
}
