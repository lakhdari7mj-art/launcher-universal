import { DropdownMenu } from "radix-ui";
import * as React from "react";

import { cn } from "@/lib/utils";

const Menu = DropdownMenu.Root;
const MenuTrigger = DropdownMenu.Trigger;

function MenuContent({ className, ...props }: React.ComponentProps<typeof DropdownMenu.Content>) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align="end"
        sideOffset={8}
        collisionPadding={16}
        className={cn(
          "z-50 min-w-60 origin-(--radix-dropdown-menu-content-transform-origin) rounded-xl border bg-popover p-1.5 shadow-2xl outline-none duration-200 ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-safe:data-[state=closed]:zoom-out-95 motion-safe:data-[state=open]:zoom-in-95",
          className,
        )}
        {...props}
      />
    </DropdownMenu.Portal>
  );
}

const MENU_ROW =
  "flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3 outline-none select-none data-[disabled]:cursor-default data-[disabled]:opacity-40 data-[highlighted]:bg-secondary [&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";

function MenuItem({ className, ...props }: React.ComponentProps<typeof DropdownMenu.Item>) {
  return <DropdownMenu.Item className={cn(MENU_ROW, className)} {...props} />;
}

function MenuCheck({ className, children, ...props }: React.ComponentProps<typeof DropdownMenu.CheckboxItem>) {
  return (
    // Plusieurs choix d'affilée : le menu reste ouvert.
    <DropdownMenu.CheckboxItem className={cn(MENU_ROW, "group/check", className)} onSelect={(e) => e.preventDefault()} {...props}>
      <span
        aria-hidden
        className="grid size-5 shrink-0 place-items-center rounded-md field group-data-[state=checked]/check:bg-primary group-data-[state=checked]/check:bg-none"
      >
        <DropdownMenu.ItemIndicator>
          <svg viewBox="0 0 16 16" fill="none" className="size-3.5! text-primary-foreground!">
            <path d="M3 8.5l3.2 3L13 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </DropdownMenu.ItemIndicator>
      </span>
      {children}
    </DropdownMenu.CheckboxItem>
  );
}

export { Menu, MENU_ROW, MenuCheck, MenuContent, MenuItem, MenuTrigger };
