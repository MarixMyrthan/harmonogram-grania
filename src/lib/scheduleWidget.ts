import { Capacitor, registerPlugin } from '@capacitor/core'

interface ScheduleWidgetPlugin {
  setDate(options: { day: string }): Promise<void>
  clear(): Promise<void>
  pin(): Promise<{ requested: boolean }>
  isAvailable(): Promise<{ available: boolean }>
}
const platform = Capacitor.getPlatform()
export const hasScheduleWidget = Capacitor.isNativePlatform() && (platform === 'android' || (platform === 'ios' && Capacitor.isPluginAvailable('ScheduleWidget')))
export const isIosWidget = platform === 'ios'
const widget = registerPlugin<ScheduleWidgetPlugin>('ScheduleWidget')
export async function widgetAvailable() {
  if (!hasScheduleWidget || !Capacitor.isPluginAvailable('ScheduleWidget')) return false
  if (!isIosWidget) return true
  return (await widget.isAvailable()).available
}
export const setWidgetDate = (day: string) => widget.setDate({ day })
export const pinWidget = () => isIosWidget ? Promise.resolve({ requested: false }) : widget.pin()
export async function clearWidget() {
  if (await widgetAvailable()) await widget.clear()
}
