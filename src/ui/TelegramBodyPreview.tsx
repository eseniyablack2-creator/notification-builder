import React, { useMemo } from 'react'
import type { LocaleCode } from '../telegramRoleFooter'
import { sanitizeTelegramHtmlForPreview } from './telegramHtml'
import { normalizeTelegramBodyLayout } from './telegramBodyLayout'

const imgProfilePicRandom06 = 'https://www.figma.com/api/mcp/asset/8ff456b5-d167-4be0-abce-69346be7ccb8'
const imgAttachIcon = 'https://www.figma.com/api/mcp/asset/95d1d86e-6fa9-4516-8e0b-1fb9480edde1'
const imgStickersIcon = 'https://www.figma.com/api/mcp/asset/e6e09f6b-5cc6-45fa-968c-a00449157e74'
const imgRecordAudioIcon = 'https://www.figma.com/api/mcp/asset/7d835d03-8368-40cd-9119-ae5792b82521'

/** Превью чата Telegram (iOS): одна плашка = эталонный body с подписью по роли. */
export function TelegramIosPreview({ body, role, locale }: { body: string; role: string; locale: LocaleCode }) {
  // `body` приходит уже собранным (с заголовком/разделителем/футером),
  // но переносы/разделитель нужно стабильно нормализовать для превью (без повторного добавления футера).
  const normalized = useMemo(() => normalizeTelegramBodyLayout(body), [body])
  const html = useMemo(() => sanitizeTelegramHtmlForPreview(normalized), [normalized])
  const botName = 'Тил Эйчар'

  return (
    <div className="telegram-ios-device-stage" aria-label="Превью Telegram в стиле iOS">
      <div className="telegram-ios-phone">
        <div className="telegram-ios-phone-screen">
          <div className="telegram-ios-statusbar" aria-hidden>
            <span className="telegram-ios-sb-time">9:41</span>
            <span className="telegram-ios-sb-island" />
            <span className="telegram-ios-sb-trailing">
              <span className="telegram-ios-sb-cell" />
              <span className="telegram-ios-sb-wifi" />
              <span className="telegram-ios-sb-battery" />
            </span>
          </div>

          <header className="telegram-ios-chat-header">
            <span className="telegram-ios-h-back">‹</span>
            <div className="telegram-ios-h-title-wrap">
              <span className="telegram-ios-h-title">{botName}</span>
              <span className="telegram-ios-h-subtitle">бот</span>
            </div>
            <span className="telegram-ios-h-avatar" aria-hidden>
              <img src={imgProfilePicRandom06} alt="" />
            </span>
          </header>

          <div className="telegram-ios-thread">
            <div className="telegram-ios-row">
              {html ? (
                <div className="telegram-ios-bubble" dangerouslySetInnerHTML={{ __html: html }} />
              ) : (
                <div className="telegram-ios-bubble telegram-ios-bubble--empty">
                  <span className="telegram-preview-placeholder">Нет текста сообщения</span>
                </div>
              )}
            </div>
          </div>

          <div className="telegram-ios-input" aria-hidden>
            <span className="telegram-ios-input-attach" aria-hidden>
              <img src={imgAttachIcon} alt="" width={30} height={30} />
            </span>
            <div className="telegram-ios-input-field" aria-hidden>
              <span className="telegram-ios-input-placeholder">Message</span>
              <img className="telegram-ios-input-stickers" src={imgStickersIcon} alt="" />
            </div>
            <span className="telegram-ios-input-mic" aria-hidden>
              <img className="telegram-ios-input-mic-img" src={imgRecordAudioIcon} alt="" />
            </span>
          </div>
          <div className="telegram-ios-home-area" aria-hidden>
            <span className="telegram-ios-home-bar" />
          </div>
        </div>
      </div>
    </div>
  )
}
