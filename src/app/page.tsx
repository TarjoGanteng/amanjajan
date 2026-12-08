import { Suspense } from "react";
import { FinanceApp } from "@/components/FinanceApp";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-slate-50">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
        </div>
      }
    >
      <FinanceApp />
    </Suspense>
  );
}
