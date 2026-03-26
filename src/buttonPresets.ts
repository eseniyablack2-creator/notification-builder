/**
 * Пресеты кнопок email: плейсхолдеры href как в дефолтных notification-templates
 * (см. также href в путях email/…/body/index.html при импорте zip).
 */
import { loadCustomButtonPresets, type StoredCustomButtonPreset } from './customButtonPresetsStorage'

export type ButtonTextMap = Record<'ru' | 'en' | 'ar' | 'be', string>

export type ButtonPresetLike = {
  id: string
  name: string
  href: string
  text: ButtonTextMap
}

export const BUTTON_PRESETS = [
  {
    id: 'profile',
    name: 'Профиль / Profile',
    href: '[[PROFILE_URL]]',
    text: { ru: 'Перейти в мой профиль', en: 'Go to My Profile', ar: 'الانتقال إلى ملفي الشخصي', be: 'Перайсці ў мой профіль' },
  },
  {
    id: 'thanks',
    name: 'Благодарности / Thanks',
    href: '[[THANKS_URL]]',
    text: { ru: 'Благодарности', en: 'Thanks', ar: 'رسائل الشكر', be: 'Падзякі' },
  },
  {
    id: 'transactions',
    name: 'Транзакции / Transactions',
    href: '[[TRANSACTIONS_URL]]',
    text: { ru: 'Транзакции', en: 'Transactions', ar: 'المعاملات', be: 'Транзакцыі' },
  },
  {
    id: 'home',
    name: 'Главная / Home',
    href: '[[HOME_URL]]',
    text: { ru: 'Перейти на главную', en: 'Go to Home', ar: 'الانتقال إلى الصفحة الرئيسية', be: 'Перайсці на галоўную' },
  },
  {
    id: 'host',
    name: 'HostUrl (часто «Поблагодарить» и др.)',
    href: '[[HostUrl]]',
    text: { ru: 'Поблагодарить', en: 'Thank', ar: 'شكرًا', be: 'Падзякі' },
  },
  {
    id: 'thank-post',
    name: 'Страница благодарности',
    href: '[[ThankPostPageUrl]]',
    text: { ru: 'Страница благодарности', en: 'Thank post', ar: 'صفحة الشكر', be: 'Старонка падзякі' },
  },
  {
    id: 'self-profile',
    name: 'Личный профиль',
    href: '[[SelfProfilePageUrl]]',
    text: { ru: 'Личный профиль', en: 'My profile', ar: 'ملفي الشخصي', be: 'Асабісты профіль' },
  },
  {
    id: 'take-survey',
    name: 'Пройти опрос',
    href: '[[TakeSurveyPageUrl]]',
    text: { ru: 'Пройти опрос', en: 'Take survey', ar: 'المسابقة', be: 'Прайсці апытанне' },
  },
  {
    id: 'take-survey-link',
    name: 'Ссылка доступа к опросу',
    href: '[[TakeSurveyLinkAccessPageUrl]]',
    text: { ru: 'Ссылка на опрос', en: 'Survey link', ar: 'رابط', be: 'Спасылка' },
  },
  {
    id: 'edit-survey',
    name: 'Редактировать опрос',
    href: '[[EditSurveyPageUrl]]',
    text: { ru: 'Страница опроса', en: 'Edit survey', ar: 'الاستبيان', be: 'Апытанне' },
  },
  {
    id: 'survey-results',
    name: 'Результаты опроса',
    href: '[[SurveyResultsPageUrl]]',
    text: { ru: 'Результаты', en: 'Results', ar: 'النتائج', be: 'Вынікі' },
  },
  {
    id: 'activities',
    name: 'Активности',
    href: '[[ActivitiesPageUrl]]',
    text: { ru: 'Активности', en: 'Activities', ar: 'الأنشطة', be: 'Актыўнасці' },
  },
  {
    id: 'manager-activities',
    name: 'Активности (manager)',
    href: '[[ManagerActivitiesPageUrl]]',
    text: { ru: 'Активности', en: 'Activities', ar: 'الأنشطة', be: 'Актыўнасці' },
  },
  {
    id: 'news-post',
    name: 'Новостной пост',
    href: '[[NewsPostPageUrl]]',
    text: { ru: 'Новость', en: 'News', ar: 'خبر', be: 'Навіна' },
  },
  {
    id: 'survey-post',
    name: 'Пост опроса',
    href: '[[SurveyPostPageUrl]]',
    text: { ru: 'Опрос', en: 'Survey', ar: 'استبيان', be: 'Апытанне' },
  },
  {
    id: 'orders',
    name: 'Заказы',
    href: '[[OrdersPageUrl]]',
    text: { ru: 'Заказы', en: 'Orders', ar: 'الطلبات', be: 'Заказы' },
  },
  {
    id: 'my-development',
    name: 'Моё развитие',
    href: '[[MyDevelopmentPageUrl]]',
    text: { ru: 'Моё развитие', en: 'My development', ar: 'تطويري', be: 'Развіццё' },
  },
  {
    id: 'teal-requests',
    name: 'Запросы Teal',
    href: '[[TealRequestsPageUrl]]',
    text: { ru: 'Запросы', en: 'Requests', ar: 'الطلبات', be: 'Запыты' },
  },
  {
    id: 'support-request',
    name: 'Поддержка',
    href: '[[SupportRequestPageUrl]]',
    text: { ru: 'Поддержка', en: 'Support', ar: 'الدعم', be: 'Падтрымка' },
  },
  {
    id: 'birthday-post',
    name: 'Пост дня рождения',
    href: '[[BirthdayPostPageUrl]]',
    text: { ru: 'Поздравление', en: 'Birthday', ar: 'عيد ميلاد', be: 'Дзень нараджэння' },
  },
  {
    id: 'chat',
    name: 'Чат',
    href: '[[ChatPageUrl]]',
    text: { ru: 'Чат', en: 'Chat', ar: 'دردشة', be: 'Чат' },
  },
  {
    id: 'cafeteria',
    name: 'Кафетерий льгот',
    href: '[[CafeteriaBenefitUrl]]',
    text: { ru: 'Льготы', en: 'Benefits', ar: 'المزايا', be: 'Перавагі' },
  },
  {
    id: 'custom-rnko',
    name: 'RNKO / кастом',
    href: '[[CustomRnkoBenefitPageUrl]]',
    text: { ru: 'Подробнее', en: 'Details', ar: 'تفاصيل', be: 'Падрабязнасці' },
  },
  {
    id: 'surprise-box',
    name: 'Surprise box',
    href: '[[SurpriseBoxPageUrl]]',
    text: { ru: 'Открыть', en: 'Open', ar: 'افتح', be: 'Адкрыць' },
  },
  {
    id: 'edit-emission',
    name: 'Редактирование эмиссии',
    href: '[[EditEmissionPageUrl]]',
    text: { ru: 'Эмиссия', en: 'Emission', ar: 'الإصدار', be: 'Эмісія' },
  },
  {
    id: 'edit-one-to-one',
    name: 'One-to-one',
    href: '[[EditOneToOnePageUrl]]',
    text: { ru: 'One-to-one', en: 'One-to-one', ar: 'One-to-one', be: 'One-to-one' },
  },
  {
    id: 'edit-post',
    name: 'Редактировать пост',
    href: '[[EditPostUrl]]',
    text: { ru: 'Пост', en: 'Post', ar: 'منشور', be: 'Пост' },
  },
  {
    id: 'edit-product',
    name: 'Редактировать продукт',
    href: '[[EditProductPageUrl]]',
    text: { ru: 'Продукт', en: 'Product', ar: 'المنتج', be: 'Прадукт' },
  },
  {
    id: 'host-survey-edit',
    name: 'Host + SurveyId (редактор опроса)',
    href: '[[HostUrl]]/edit-survey/[[SurveyId]]',
    text: { ru: 'Редактировать опрос', en: 'Edit survey', ar: 'تحرير', be: 'Рэдагаваць' },
  },
] as const

/** Встроенный или пользовательский пресет по id */
export function findButtonPreset(presetId: string, custom: StoredCustomButtonPreset[] = []): ButtonPresetLike {
  const fromCustom = custom.find((p) => p.id === presetId)
  if (fromCustom) return fromCustom
  const builtIn = BUTTON_PRESETS.find((p) => p.id === presetId)
  if (builtIn) return builtIn
  return BUTTON_PRESETS[0]
}

export function inferPresetIdFromHref(href: string): string {
  const h = href.trim()
  const custom = loadCustomButtonPresets()
  const exactCustom = custom.find((p) => p.href === h)
  if (exactCustom) return exactCustom.id
  const exact = BUTTON_PRESETS.find((p) => p.href === h)
  if (exact) return exact.id
  return 'profile'
}
