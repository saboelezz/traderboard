import { Loading } from "@/components/Loading"
import { cn } from "@/lib/utils"

/** The place of something that is still loading. A tall one (12rem and up) has room for the waiting sign. */
function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const tall = Number(/\bh-(\d+)/.exec(className ?? "")?.[1] ?? 99) >= 48
  return (
    <div className={cn("bone rounded-md", tall && "bone-tall", className)} {...props}>
      {tall && <Loading />}
    </div>
  )
}

export { Skeleton }
