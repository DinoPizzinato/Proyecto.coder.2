import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function requestNotificationPermission() {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export async function scheduleTaskReminder(
  taskId: number,
  title: string,
  dueDate: string | null,
  dueTime: string | null,
) {
  if (!dueDate || !dueTime) return null;
  const granted = await requestNotificationPermission();
  if (!granted) return null;
  const date = new Date(`${dueDate}T${dueTime}:00`);
  if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orvia-reminders', {
      name: 'Recordatorios de ORVIA',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 500, 250, 500],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
    });
  }

  return Notifications.scheduleNotificationAsync({
    identifier: `orvia-task-${taskId}`,
    content: {
      title: 'ORVIA recuerda',
      body: title,
      data: { type: 'task', taskId },
      priority: Notifications.AndroidNotificationPriority.HIGH,
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
}

export async function cancelTaskReminder(taskId: number) {
  await Notifications.cancelScheduledNotificationAsync(`orvia-task-${taskId}`);
}
