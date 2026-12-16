import * as TaskManager from "expo-task-manager";
import * as BackgroundTask from "expo-background-task";
import { Platform } from "react-native";
import { restore } from "./rounds-api";
import { flush } from "./rounds-outbox";

const task = "legalmetrics-rounds-sync";
if (Platform.OS !== "web") {
 TaskManager.defineTask(task, async () => {
  try {
   const user = await restore();
   if (user) await flush(user);
   return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
   return BackgroundTask.BackgroundTaskResult.Failed;
  }
 });
}
export async function registerSync() {
 if (Platform.OS !== "web" && await TaskManager.isAvailableAsync() && !await TaskManager.isTaskRegisteredAsync(task)) {
  await BackgroundTask.registerTaskAsync(task, { minimumInterval: 15 });
 }
}
