import { useEffect, useState } from 'react'
import { Bell, CheckCheck, CircleAlert, Clock3, Package, ShoppingCart, TriangleAlert, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.tsx'
import './NotificationsCenter.css'
import { dismissNotification, listNotifications, markAllNotificationsRead, markNotificationRead, type ApiNotification } from '../../api/workflow.ts'
import { useOrganizationTimezone } from '../../context/OrganizationTimezoneContext.tsx'
import { formatTimestamp } from '../../utils/dateTime.ts'

interface NotificationItem {
  id: string
  title: string
  message: string
  time: string
  category: 'Inventory' | 'Sales' | 'System' | 'Orders'
  unread: boolean
  branchId?: string
}

const categoryIcons = {
  Inventory: Package,
  Sales: ShoppingCart,
  System: CheckCheck,
  Orders: Clock3,
}

function NotificationsCenter({ onNavigateHome }: { onNavigateHome: () => void }) {
  const { user } = useAuth()
  const { timeZone } = useOrganizationTimezone()
  const isOwner = user?.role === 'OWNER'
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [filter, setFilter] = useState('All notifications')

  useEffect(() => {
    let active = true
    listNotifications()
      .then((records: ApiNotification[]) => {
        if (!active) return
        setNotifications(records.map((item) => ({
          id: item.id,
          title: item.title,
          message: item.message,
          time: item.createdAt,
          category: item.category,
          unread: item.unread,
          branchId: item.branchId ?? undefined,
        })))
      })
      .catch((error) => console.error('Could not load notifications.', error))
    return () => { active = false }
  }, [])

  const visibleNotifications = isOwner
    ? notifications
    : notifications.filter((item) => item.branchId === user?.branchId || item.branchId === undefined)
  const unreadCount = visibleNotifications.filter((item) => item.unread).length
  const filteredNotifications = visibleNotifications.filter((item) => filter === 'All notifications' || (filter === 'Unread' ? item.unread : item.category === filter))

  const markRead = async (id: string) => {
    await markNotificationRead(id).catch((error) => console.error('Could not mark notification read.', error))
    setNotifications((current) => current.map((item) => item.id === id ? { ...item, unread: false } : item))
  }
  const markAllRead = async () => {
    await markAllNotificationsRead().catch((error) => console.error('Could not mark notifications read.', error))
    setNotifications((current) => current.map((item) => visibleNotifications.some((visible) => visible.id === item.id) ? { ...item, unread: false } : item))
  }
  const dismiss = async (id: string) => {
    await dismissNotification(id).catch((error) => console.error('Could not dismiss notification.', error))
    setNotifications((current) => current.filter((item) => item.id !== id))
  }

  return (
    <section className="notifications-page" aria-labelledby="notifications-title">
      <div className="notifications-heading-row">
        <div><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Notifications</b></div><h1 id="notifications-title">Notifications</h1><p>{isOwner ? 'Review alerts and updates across your pharmacy workspace.' : 'Review alerts and updates for your assigned branch.'}</p></div>
        <button className="notifications-mark-button" type="button" onClick={markAllRead} disabled={unreadCount === 0}><CheckCheck size={14} /> Mark all as read</button>
      </div>

      <div className="notifications-summary">
        <article><span className="notifications-summary-icon"><Bell size={17} /></span><div><small>Unread notifications</small><strong>{unreadCount}</strong></div></article>
        <article><span className="notifications-summary-icon notifications-summary-icon--inventory"><TriangleAlert size={17} /></span><div><small>Inventory alerts</small><strong>{visibleNotifications.filter((item) => item.category === 'Inventory').length}</strong></div></article>
        <article><span className="notifications-summary-icon notifications-summary-icon--orders"><Clock3 size={17} /></span><div><small>Order updates</small><strong>{visibleNotifications.filter((item) => item.category === 'Orders').length}</strong></div></article>
      </div>

      <section className="notifications-panel" aria-label="Notification center">
        <div className="notifications-toolbar">
          <div className="notifications-tabs" role="tablist" aria-label="Notification filters">
            {['All notifications', 'Unread', 'Inventory', 'Sales', 'Orders', 'System'].map((item) => <button key={item} type="button" role="tab" aria-selected={filter === item} className={filter === item ? 'notifications-tab notifications-tab--active' : 'notifications-tab'} onClick={() => setFilter(item)}>{item}{item === 'Unread' && unreadCount > 0 ? <span>{unreadCount}</span> : null}</button>)}
          </div>
          <button type="button" className="notifications-back-button" onClick={onNavigateHome}>Back to dashboard</button>
        </div>

        <div className="notifications-list">
          {filteredNotifications.map((item) => {
            const Icon = categoryIcons[item.category]
            return <article key={item.id} className={item.unread ? 'notification-row notification-row--unread' : 'notification-row'}><button type="button" className={`notification-row-icon notification-row-icon--${item.category.toLowerCase()}`} aria-label={`Open ${item.title}`} onClick={() => markRead(item.id)}><Icon size={17} /></button><button type="button" className="notification-row-content" onClick={() => markRead(item.id)}><span><b>{item.title}</b>{item.unread && <i>Unread</i>}</span><p>{item.message}</p><small>{formatTimestamp(item.time, timeZone)}</small></button><button type="button" className="notification-dismiss" aria-label={`Dismiss ${item.title}`} onClick={() => dismiss(item.id)}><X size={14} /></button></article>
          })}
          {filteredNotifications.length === 0 && <div className="notifications-empty"><CircleAlert size={20} /><b>No notifications found</b><small>There is nothing in this filter right now.</small></div>}
        </div>
      </section>
    </section>
  )
}

export default NotificationsCenter
