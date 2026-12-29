"use client";

import { installMockApi } from "@/lib/mock-api";

installMockApi();

export function MockBoot({ children }: { children: React.ReactNode }) {
  return children;
}
