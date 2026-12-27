import { Tabs as TabsPrimitive } from "radix-ui";
import * as React from "react";

import { cn } from "@/lib/utils";

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col", className)} {...props} />;
}

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn("flex flex-col gap-1.5", className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "press relative flex h-15 w-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-[14px] text-xs font-medium text-foreground/65 outline-none data-[state=inactive]:hover:bg-white/8 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring data-[state=active]:text-foreground [&>*]:relative [&_svg]:size-5.5",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("mx-auto flex h-full w-full max-w-[2000px] flex-col gap-5 outline-none data-[state=inactive]:hidden *:rise [&>:nth-child(2)]:[--i:1] [&>:nth-child(3)]:[--i:2] [&>:nth-child(n+4)]:[--i:3]", className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
