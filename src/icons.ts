// Only the selected Kubai icon modules are bundled.
import { createContext, createElement, useContext, type ComponentProps } from 'react'
import KubaiPlane from 'kubai-icons-react/icons/send'
import KubaiChats from 'kubai-icons-react/icons/messages-square'
import KubaiOpenMail from 'kubai-icons-react/icons/mail-open'
import KubaiMailPlus from 'kubai-icons-react/icons/mail-plus'
import KubaiPlus from 'kubai-icons-react/line/icons/plus'
import KubaiDownload from 'kubai-icons-react/line/icons/download'
import KubaiSmartMail from 'kubai-icons-react/icons/mail-sparkle'
import KubaiNewLetter from 'kubai-icons-react/icons/mail-plus'
import KubaiTray from 'kubai-icons-react/icons/inbox'
import KubaiShine from 'kubai-icons-react/icons/sparkles'
import KubaiGoldStar from 'kubai-icons-react/icons/star'
import KubaiLater from 'kubai-icons-react/icons/clock'
import KubaiDraftIcon from 'kubai-icons-react/icons/notebook-pen'
import KubaiBoxIcon from 'kubai-icons-react/icons/archive'
import KubaiBin from 'kubai-icons-react/icons/trash'
import KubaiSuccess from 'kubai-icons-react/icons/circle-check'
import KubaiImportIcon from 'kubai-icons-react/icons/file-up'
import KubaiLayersIcon from 'kubai-icons-react/icons/layers'
import KubaiSafeIcon from 'kubai-icons-react/icons/shield-check'
import KubaiKeys from 'kubai-icons-react/icons/keyboard'
import KubaiGear from 'kubai-icons-react/icons/settings'
import KubaiCal from 'kubai-icons-react/icons/calendar'
import KubaiSunIcon from 'kubai-icons-react/icons/sun'
import KubaiDayIcon from 'kubai-icons-react/icons/cloud-sun'
import KubaiMoonIcon from 'kubai-icons-react/icons/moon'
import KubaiDoneMail from 'kubai-icons-react/icons/mail-check'
import KubaiPartyIcon from 'kubai-icons-react/icons/party-popper'
import KubaiFindIcon from 'kubai-icons-react/icons/search'
import KubaiSearch from 'kubai-icons-react/line/icons/search'
import KubaiPanelLeftClose from 'kubai-icons-react/line/icons/panel-left-close'
import KubaiPanelLeftOpen from 'kubai-icons-react/line/icons/panel-left-open'
import KubaiSquarePen from 'kubai-icons-react/line/icons/square-pen'
import KubaiPencil from 'kubai-icons-react/line/icons/pencil'
import KubaiClock from 'kubai-icons-react/line/icons/clock'
import KubaiStar from 'kubai-icons-react/line/icons/star'
import KubaiSettings from 'kubai-icons-react/line/icons/settings'
import KubaiUpload from 'kubai-icons-react/line/icons/upload'
import KubaiX from 'kubai-icons-react/line/icons/x'
import KubaiSliders from 'kubai-icons-react/line/icons/sliders'
import KubaiFocus from 'kubai-icons-react/line/icons/focus'
import KubaiCheck from 'kubai-icons-react/line/icons/check'
import KubaiCircleCheck from 'kubai-icons-react/line/icons/circle-check'
import KubaiArrowLeft from 'kubai-icons-react/line/icons/arrow-left'
import KubaiArrowRight from 'kubai-icons-react/line/icons/arrow-right'
import KubaiArrowUpRight from 'kubai-icons-react/line/icons/arrow-up-right'
import KubaiChevronLeft from 'kubai-icons-react/line/icons/chevron-left'
import KubaiChevronRight from 'kubai-icons-react/line/icons/chevron-right'
import KubaiMore from 'kubai-icons-react/line/icons/more-horizontal'
import KubaiZap from 'kubai-icons-react/line/icons/zap'
import KubaiChevronsUpDown from 'kubai-icons-react/line/icons/chevrons-up-down'
import KubaiMenuIcon from 'kubai-icons-react/line/icons/menu'
import KubaiCopy from 'kubai-icons-react/line/icons/copy'
import KubaiReply from 'kubai-icons-react/line/icons/reply'
import KubaiSend from 'kubai-icons-react/line/icons/send'
import KubaiMail from 'kubai-icons-react/line/icons/mail'
import KubaiInbox from 'kubai-icons-react/line/icons/inbox'
import KubaiMailOpen from 'kubai-icons-react/line/icons/mail-open'
import KubaiMessagesSquare from 'kubai-icons-react/line/icons/messages-square'
import KubaiMailUnread from 'kubai-icons-react/line/icons/mail-unread'
import KubaiTrash from 'kubai-icons-react/line/icons/trash'
import KubaiArchive from 'kubai-icons-react/line/icons/archive'
import KubaiRotateCcw from 'kubai-icons-react/line/icons/rotate-ccw'
import KubaiCalendar from 'kubai-icons-react/line/icons/calendar'
import KubaiFileText from 'kubai-icons-react/line/icons/file-text'
import KubaiKeyboard from 'kubai-icons-react/line/icons/keyboard'
import KubaiExternalLink from 'kubai-icons-react/line/icons/external-link'
import KubaiLink from 'kubai-icons-react/line/icons/link'
import KubaiLock from 'kubai-icons-react/line/icons/lock'
import KubaiInfo from 'kubai-icons-react/line/icons/info'
import KubaiUndo from 'kubai-icons-react/line/icons/undo-2'
import KubaiArrowDown from 'kubai-icons-react/line/icons/arrow-down'
import KubaiArrowUp from 'kubai-icons-react/line/icons/arrow-up'
import KubaiSun from 'kubai-icons-react/line/icons/sun'
import KubaiMoon from 'kubai-icons-react/line/icons/moon'
import KubaiMonitor from 'kubai-icons-react/line/icons/monitor'
import KubaiMinus from 'kubai-icons-react/line/icons/minus'
import KubaiTimer from 'kubai-icons-react/line/icons/timer'
import KubaiEye from 'kubai-icons-react/line/icons/eye'
import KubaiShieldCheck from 'kubai-icons-react/line/icons/shield-check'
import KubaiPaperclip from 'kubai-icons-react/line/icons/paperclip'
import KubaiCornerDownLeft from 'kubai-icons-react/line/icons/corner-down-left'
import KubaiCheckCheck from 'kubai-icons-react/line/icons/check-check'
import KubaiSparkles from 'kubai-icons-react/line/icons/sparkles'
import KubaiSpinner from 'kubai-icons-react/line/icons/loader-circle'
import KubaiCircleAlert from 'kubai-icons-react/line/icons/circle-alert'
import KubaiType from 'kubai-icons-react/line/icons/type'
import KubaiFilter from 'kubai-icons-react/line/icons/filter'
import KubaiExpand from 'kubai-icons-react/line/icons/expand'
import KubaiCloudSun from 'kubai-icons-react/line/icons/cloud-sun'
import KubaiSave from 'kubai-icons-react/line/icons/save'
import KubaiLanguages from 'kubai-icons-react/line/icons/languages'

export const IconMotion=createContext(true)

// Kubai animates SVG geometry independently of CSS. Respect the app preference
// as well as system motion settings for all icons, including those in portals.
function withMotion(Icon:typeof KubaiPlane) {
  return function MailIcon(props:ComponentProps<typeof KubaiPlane>) {
    const enabled=useContext(IconMotion)
    return createElement(Icon, enabled?props:{...props,trigger:'none',hover:false})
  }
}

export const Plane = withMotion(KubaiPlane)
export const Languages = withMotion(KubaiLanguages)
export const Chats = withMotion(KubaiChats)
export const OpenMail = withMotion(KubaiOpenMail)
export const MailPlus = withMotion(KubaiMailPlus)
export const Plus = withMotion(KubaiPlus)
export const Download = withMotion(KubaiDownload)
export const SmartMail = withMotion(KubaiSmartMail)
export const NewLetter = withMotion(KubaiNewLetter)
export const Tray = withMotion(KubaiTray)
export const Shine = withMotion(KubaiShine)
export const GoldStar = withMotion(KubaiGoldStar)
export const Later = withMotion(KubaiLater)
export const DraftIcon = withMotion(KubaiDraftIcon)
export const BoxIcon = withMotion(KubaiBoxIcon)
export const Bin = withMotion(KubaiBin)
export const Success = withMotion(KubaiSuccess)
export const ImportIcon = withMotion(KubaiImportIcon)
export const LayersIcon = withMotion(KubaiLayersIcon)
export const SafeIcon = withMotion(KubaiSafeIcon)
export const Keys = withMotion(KubaiKeys)
export const Gear = withMotion(KubaiGear)
export const Cal = withMotion(KubaiCal)
export const SunIcon = withMotion(KubaiSunIcon)
export const DayIcon = withMotion(KubaiDayIcon)
export const MoonIcon = withMotion(KubaiMoonIcon)
export const DoneMail = withMotion(KubaiDoneMail)
export const PartyIcon = withMotion(KubaiPartyIcon)
export const FindIcon = withMotion(KubaiFindIcon)
export const Search = withMotion(KubaiSearch)
export const PanelLeftClose = withMotion(KubaiPanelLeftClose)
export const PanelLeftOpen = withMotion(KubaiPanelLeftOpen)
export const SquarePen = withMotion(KubaiSquarePen)
export const Pencil = withMotion(KubaiPencil)
export const Clock = withMotion(KubaiClock)
export const Star = withMotion(KubaiStar)
export const Settings = withMotion(KubaiSettings)
export const Upload = withMotion(KubaiUpload)
export const X = withMotion(KubaiX)
export const Sliders = withMotion(KubaiSliders)
export const Focus = withMotion(KubaiFocus)
export const Check = withMotion(KubaiCheck)
export const CircleCheck = withMotion(KubaiCircleCheck)
export const ArrowLeft = withMotion(KubaiArrowLeft)
export const ArrowRight = withMotion(KubaiArrowRight)
export const ArrowUpRight = withMotion(KubaiArrowUpRight)
export const ChevronLeft = withMotion(KubaiChevronLeft)
export const ChevronRight = withMotion(KubaiChevronRight)
export const More = withMotion(KubaiMore)
export const Zap = withMotion(KubaiZap)
export const ChevronsUpDown = withMotion(KubaiChevronsUpDown)
export const MenuIcon = withMotion(KubaiMenuIcon)
export const Copy = withMotion(KubaiCopy)
export const Reply = withMotion(KubaiReply)
export const Send = withMotion(KubaiSend)
export const Mail = withMotion(KubaiMail)
export const Inbox = withMotion(KubaiInbox)
export const MailOpen = withMotion(KubaiMailOpen)
export const MessagesSquare = withMotion(KubaiMessagesSquare)
export const MailUnread = withMotion(KubaiMailUnread)
export const Trash = withMotion(KubaiTrash)
export const Archive = withMotion(KubaiArchive)
export const RotateCcw = withMotion(KubaiRotateCcw)
export const Calendar = withMotion(KubaiCalendar)
export const FileText = withMotion(KubaiFileText)
export const Keyboard = withMotion(KubaiKeyboard)
export const ExternalLink = withMotion(KubaiExternalLink)
export const Link = withMotion(KubaiLink)
export const Lock = withMotion(KubaiLock)
export const Info = withMotion(KubaiInfo)
export const Undo = withMotion(KubaiUndo)
export const ArrowDown = withMotion(KubaiArrowDown)
export const ArrowUp = withMotion(KubaiArrowUp)
export const Sun = withMotion(KubaiSun)
export const Moon = withMotion(KubaiMoon)
export const Monitor = withMotion(KubaiMonitor)
export const Minus = withMotion(KubaiMinus)
export const Timer = withMotion(KubaiTimer)
export const Eye = withMotion(KubaiEye)
export const ShieldCheck = withMotion(KubaiShieldCheck)
export const Paperclip = withMotion(KubaiPaperclip)
export const CornerDownLeft = withMotion(KubaiCornerDownLeft)
export const CheckCheck = withMotion(KubaiCheckCheck)
export const Sparkles = withMotion(KubaiSparkles)
export const Spinner = withMotion(KubaiSpinner)
export const CircleAlert = withMotion(KubaiCircleAlert)
export const Type = withMotion(KubaiType)
export const Filter = withMotion(KubaiFilter)
export const Expand = withMotion(KubaiExpand)
export const CloudSun = withMotion(KubaiCloudSun)
export const Save = withMotion(KubaiSave)
