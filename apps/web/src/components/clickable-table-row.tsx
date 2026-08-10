import { DashboardLink } from "@/components/dashboard-link";
import { chevronClass, rowCompact } from "@/lib/dashboard-ui";

type ClickableTableRowProps = {
  href: string;
  children: React.ReactNode;
};

export function ClickableTableRow({ href, children }: ClickableTableRowProps) {
  return (
    <tr className="group hover:bg-green-50">
      {children}
      <td className={`${rowCompact} w-10 text-right`}>
        <DashboardLink
          href={href}
          className={`${chevronClass} inline-block`}
          aria-label="Ouvrir la fiche"
        >
          ›
        </DashboardLink>
      </td>
    </tr>
  );
}

export function PlayerCellLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <td className={rowCompact}>
      <DashboardLink href={href} className="block min-w-0">
        {children}
      </DashboardLink>
    </td>
  );
}
