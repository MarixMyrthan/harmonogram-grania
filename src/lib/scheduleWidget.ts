import { Capacitor, registerPlugin } from '@capacitor/core'

interface ScheduleWidgetPlugin {
  setDate(options: { day: string }): Promise<void>
  clear(): Promise<void>
  pin(): Promise<{ requested: boolean }>
}

export const hasScheduleWidget = Capacitor.getPlatform() === 'android' && Capacitor.isNativePlatform()
const widget = registerPlugin<ScheduleWidgetPlugin>('ScheduleWidget')
export const setWidgetDate = (day: string) => widget.setDate({ day })
export const pinWidget = () => widget.pin()
export async function clearWidget() {
  if (hasScheduleWidget) await widget.clear()
}
