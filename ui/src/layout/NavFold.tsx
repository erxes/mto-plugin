import { type Icon, IconChevronDown } from '@tabler/icons-react';
import { cn, Sidebar, TextOverflowTooltip } from 'erxes-ui';
import { type ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

export interface NavFoldLink {
  to: string;
  name: string;
  icon: Icon;
  count?: ReactNode;
  isActive?: boolean;
}

const isIn = (pathname: string, section: string) =>
  pathname === section || pathname.startsWith(`${section}/`);

export const NavFold = ({
  icon: FoldIcon,
  name,
  links,
  defaultOpen = true,
}: {
  icon: Icon;
  name: string;
  links: NavFoldLink[];
  defaultOpen?: boolean;
}) => {
  const { pathname } = useLocation();
  const activeOf = (link: NavFoldLink) => link.isActive ?? isIn(pathname, link.to);
  const inside = links.some(activeOf);
  const [open, setOpen] = useState(defaultOpen || inside);

  return (
    <Sidebar.MenuItem>
      <Sidebar.MenuButton
        isActive={inside && !open}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <FoldIcon />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <IconChevronDown
          className={cn('size-4 text-muted-foreground transition-transform', !open && '-rotate-90')}
        />
      </Sidebar.MenuButton>
      {open && (
        <Sidebar.Sub>
          {links.map((link) => {
            const LinkIcon = link.icon;

            return (
              <Sidebar.SubItem key={link.to}>
                <Sidebar.SubButton isActive={activeOf(link)} render={<Link to={link.to} />}>
                  <LinkIcon />
                  <span className="flex min-w-0 flex-1">
                    <TextOverflowTooltip value={link.name} />
                  </span>
                  {link.count !== undefined && (
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {link.count}
                    </span>
                  )}
                </Sidebar.SubButton>
              </Sidebar.SubItem>
            );
          })}
        </Sidebar.Sub>
      )}
    </Sidebar.MenuItem>
  );
};
