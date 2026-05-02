import { ReactNode } from "react";
import { Sidebar } from "./Sidebar";

export function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col md:flex-row min-h-[100dvh] bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 w-full max-w-full overflow-x-hidden p-4 md:p-8">
        <div className="mx-auto max-w-6xl w-full h-full">
          {children}
        </div>
      </main>
    </div>
  );
}
