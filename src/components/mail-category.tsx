import { Check, ChevronDown, Gamepad2, Mail as MailIcon, Newspaper, Package, ReceiptEuro, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import type { Mail, MailState } from "@/lib/mails";
import type { Category } from "@/lib/sorting";
import { cn } from "@/lib/utils";

export const CATEGORIES: Record<Category, { label: string; Icon: LucideIcon; color: string }> = {
  personal: { label: "Personnel", Icon: UserRound, color: "#f5a9d0" },
  purchases: { label: "Achats et factures", Icon: ReceiptEuro, color: "#9fe0b4" },
  deliveries: { label: "Livraisons", Icon: Package, color: "#ffd98a" },
  games: { label: "Jeux", Icon: Gamepad2, color: "#b9b6ff" },
  security: { label: "Comptes et sécurité", Icon: ShieldCheck, color: "#8fd3f0" },
  other: { label: "Divers", Icon: MailIcon, color: "#d5dde3" },
  news: { label: "Newsletters et pubs", Icon: Newspaper, color: "#b4c0c9" },
};
export const ORDER = Object.keys(CATEGORIES) as Category[];

const ITEM =
  "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 outline-none data-[highlighted]:bg-secondary [&_svg]:size-4.5 [&_svg]:shrink-0";

/** La catégorie d'un mail. La corriger vaut pour tous les mails de cet expéditeur. */
export function CategoryMenu({ mail, state }: { mail: Mail; state: MailState }) {
  const current = state.categories.get(mail.id) ?? null;
  const chosen = Object.hasOwn(state.senders, mail.address.toLowerCase());
  const { label, Icon, color } = current ? CATEGORIES[current] : { label: "Pas encore trié", Icon: MailIcon, color: CATEGORIES.other.color };
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={`Catégorie : ${label}. Changer`}
        className="control press flex h-11 cursor-pointer items-center gap-2 rounded-md px-3.5 font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring [&_svg]:size-4.5"
      >
        <Icon style={{ color }} />
        {label}
        <ChevronDown className="text-muted-foreground" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={16}
          className="z-50 w-72 origin-(--radix-dropdown-menu-content-transform-origin) rounded-xl border bg-popover p-1.5 shadow-2xl duration-150 ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-safe:data-[state=closed]:zoom-out-95 motion-safe:data-[state=open]:zoom-in-95"
        >
          <DropdownMenu.Label className="px-3 pt-2 pb-1.5 text-sm text-balance text-muted-foreground">
            Pour tous les mails de {mail.address || mail.from}
          </DropdownMenu.Label>
          {ORDER.map((category) => {
            const { label, Icon, color } = CATEGORIES[category];
            return (
              <DropdownMenu.Item key={category} className={ITEM} onSelect={() => state.setCategory(mail, category)}>
                <Icon style={{ color }} />
                <span className="flex-1">{label}</span>
                {category === current && <Check aria-label="Choisie" />}
              </DropdownMenu.Item>
            );
          })}
          {chosen && (
            <>
              <DropdownMenu.Separator className="mx-3 my-1.5 h-px bg-border" />
              <DropdownMenu.Item className={cn(ITEM, "text-foreground/85")} onSelect={() => state.setCategory(mail, null)}>
                Laisser l’app choisir
              </DropdownMenu.Item>
            </>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
