import type { MouseEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SharePerson } from '../api/client';
import { CardOwnerContext } from '../components/checkin-card/CardShell';

/** Where someone else's check-in opens: a read-only page for it. */
export function sharedDetailPath(item: { user_id: string; type: string; id: string }): string {
  return `/shared/${item.user_id}/${encodeURIComponent(item.type)}/${item.id}`;
}

/**
 * Hosts someone else's check-in card. The card carries their dot, and since
 * its links and buttons would act on your own data (your venue pages, your
 * edit forms), every link or button in it opens the read-only shared
 * check-in instead, except photo thumbnails, which open the photo.
 */
export function SharedCard({
  owner,
  item,
  children,
}: {
  owner: SharePerson;
  item: { user_id: string; type: string; id: string };
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const onClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-shared-photo]')) return;
    const control = target.closest('a, button');
    if (!control || !e.currentTarget.contains(control)) return;
    e.preventDefault();
    e.stopPropagation();
    navigate(sharedDetailPath(item));
  };
  return (
    <CardOwnerContext.Provider value={owner}>
      <div onClickCapture={onClickCapture} data-shared-owner={owner.id}>
        {children}
      </div>
    </CardOwnerContext.Provider>
  );
}
