// Every call to the backend goes through one of these services.
// To connect a different backend, only this folder changes — screens stay the same.
export { authService } from './authService.js';
export { employeeService } from './employeeService.js';
export { taskService } from './taskService.js';
export { recurringService } from './recurringService.js';
export { holidayService } from './holidayService.js';
export { notificationService } from './notificationService.js';
export { reportService } from './reportService.js';
export { workflowService } from './workflowService.js';
export { profilePhotoService } from './profilePhotoService.js';
export { publicFormService, formLinkUrl } from './publicFormService.js';
export { ticketService } from './ticketService.js';
export { leaveService, leaveRequestService } from './leaveService.js';
export { noteService } from './noteService.js';
export { achievementService } from './achievementService.js';
export { companyEventService } from './companyEventService.js';
export { bulletinService } from './bulletinService.js';
export { imageService } from './imageService.js';
export { instrumentService } from './instrumentService.js';
export { policyService, publicPolicyService, policyLinkUrl, myPolicyService } from './policyService.js';
