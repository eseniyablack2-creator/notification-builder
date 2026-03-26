import React, { useMemo } from 'react'

function stripTags(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Статичная иконка приложения в превью push (не логотип из редактора). */
const PUSH_APP_ICON = `${import.meta.env.BASE_URL}push-notification-icon.png`

/** Превью push в стиле списка уведомлений iOS (метаданные + иконка + заголовок + текст). */
export function PushIosPreview({ topic, body }: { topic: string; body: string }) {
  const title = (topic || '').trim() || 'Новое уведомление'
  const subtitle = useMemo(() => stripTags(body || ''), [body])

  return (
    <div className="telegram-ios-device-stage" aria-label="Превью push-уведомления в стиле iOS">
      <div className="telegram-ios-phone">
        <div className="push-ios-lock-screen">
          <div className="telegram-ios-statusbar" aria-hidden>
            <span className="telegram-ios-sb-time">9:41</span>
            <span className="telegram-ios-sb-island" />
            <span className="telegram-ios-sb-trailing">
              <span className="telegram-ios-sb-cell" />
              <span className="telegram-ios-sb-wifi" />
              <span className="telegram-ios-sb-battery" />
            </span>
          </div>

          <div className="push-ios-notification-nc" dir="auto">
            <div className="push-ios-nc-body">
              <div className="push-ios-notification-icon-wrap">
                <img className="push-ios-notification-icon" src={PUSH_APP_ICON} alt="" />
              </div>
              <div className="push-ios-nc-copy">
                <div className="push-ios-nc-meta">
                  <span className="push-ios-nc-title-inline" title={title}>
                    {title}
                  </span>
                  <span className="push-ios-nc-time">сейчас</span>
                </div>
                {subtitle ? (
                  <div className="push-ios-nc-desc" title={subtitle}>
                    {subtitle}
                  </div>
                ) : (
                  <div className="push-ios-nc-desc push-ios-nc-desc--placeholder">Нет текста</div>
                )}
              </div>
            </div>
          </div>

          <div className="push-ios-lock-spacer" aria-hidden />

          <div className="push-ios-lock-clock" aria-hidden>
            <span className="push-ios-lock-clock-time">9:41</span>
            <span className="push-ios-lock-clock-date">Чт 26 марта</span>
          </div>

          <div className="telegram-ios-home-area push-ios-home-area" aria-hidden>
            <span className="telegram-ios-home-bar" />
          </div>
        </div>
      </div>
    </div>
  )
}
