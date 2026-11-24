import { Breadcrumb, buttonVariants } from 'erxes-ui';
import { type ComponentType, Fragment } from 'react';
import { Link } from 'react-router-dom';

interface Crumb {
  label: string;
  to: string;
  icon?: ComponentType<{ className?: string }>;
}

export const AppBreadcrumb = ({ items }: { items: Crumb[] }) => (
  <Breadcrumb>
    <Breadcrumb.List>
      {items.map((item, index) => {
        const Icon = item.icon;

        const label = (
          <>
            {Icon && <Icon />}
            {item.label}
          </>
        );

        return (
          <Fragment key={item.to}>
            {index > 0 && <Breadcrumb.Separator />}
            <Breadcrumb.Item>
              {index === items.length - 1 ? (
                <Breadcrumb.Page>
                  <span className="inline-flex h-8 items-center gap-2 px-2">{label}</span>
                </Breadcrumb.Page>
              ) : (
                <Link to={item.to} className={buttonVariants({ variant: 'ghost' })}>
                  {label}
                </Link>
              )}
            </Breadcrumb.Item>
          </Fragment>
        );
      })}
    </Breadcrumb.List>
  </Breadcrumb>
);
