import { NextResponse } from "next/server";

const denied = NextResponse.json(
  { error: "Direct order writes are not allowed. Use the transition service." },
  { status: 403 },
);

export function POST() {
  return denied;
}

export function PUT() {
  return denied;
}

export function PATCH() {
  return denied;
}

export function DELETE() {
  return denied;
}
