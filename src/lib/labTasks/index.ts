import { databaseTasks } from "./database";
import { circuitTasks } from "./circuits";
import { programmingTasks } from "./programming";
import { learningTasks, xorTask } from "./learning";
import { graphicsTasks } from "./graphics";
import { compilerTasks, cykTask } from "./compiler";
import { gitTasks } from "./git";
import { eventTasks } from "./events";
export const studioTasks = [
  ...programmingTasks,
  ...databaseTasks,
  ...circuitTasks,
  xorTask,
  ...learningTasks,
  ...graphicsTasks,
  cykTask,
  ...compilerTasks,
  ...gitTasks,
  ...eventTasks,
];
export const getStudioTask = (id: string) =>
  studioTasks.find((t) => t.id === id);
