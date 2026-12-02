import { QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import type { ReactElement } from "react";
import { createQueryClient } from "@/lib/queryClient";

export async function settled(client: ReturnType<typeof createQueryClient>) {
  await waitFor(() => expect(client.isFetching() + client.isMutating()).toBe(0));
}

export function renderWithClient(ui: ReactElement) {
  const client = createQueryClient();
  const view = render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  return { ...view, client };
}
