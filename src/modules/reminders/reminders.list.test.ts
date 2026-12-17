import { describe, it, expect, vi, beforeEach } from 'vitest';
const prismaMock={reminder:{findMany:vi.fn()}};
vi.mock('../../core/db/prisma.js',()=>({default:prismaMock}));
vi.mock('../../core/services/waapi/waapi.service.js',()=>({sendWhatsAppMessage:vi.fn()}));
const {ReminderService}=await import('./reminders.service.js');
const service=new ReminderService();
beforeEach(()=>{vi.clearAllMocks();prismaMock.reminder.findMany.mockResolvedValue([{id:'reminder'}]);});
describe('Consultant reminder listing',()=>{
  it('reports the actual delivery transport while preserving consultant scope',async()=>{
    const result=await service.listConsultantReminders({id:'consultant',role:'CONSULTANT'});
    expect(result).toEqual([{id:'reminder',channel:'WHATSAPP'}]);
    expect(prismaMock.reminder.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{type:'MEMO_REQUEST',recipientId:'consultant'}}));
  });
  it('keeps lawyers scoped to their accepted assigned cases',async()=>{
    await service.listConsultantReminders({id:'lawyer',role:'LAWYER'});
    expect(prismaMock.reminder.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{type:'MEMO_REQUEST',case:{preferredLawyerId:'lawyer',assignmentStatus:'ACCEPTED'}}}));
  });
});
