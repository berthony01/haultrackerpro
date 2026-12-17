import { supabase } from '@/integrations/supabase/client';

/**
 * Gate C items 12 and 14: one accept path for the invite link and the
 * in-app pending invite. Accepting also enables the free Driver tools
 * capability the acting workspace needs, so there is no /start detour.
 * The consent copy shown before Accept covers that enablement.
 */
export const ASSISTANT_ACCEPT_CONSENT =
  'Accepting gives you access to this driver\u2019s records within the permissions they granted. ' +
  'It also turns on the free Driver tools on your own account, which the managing workspace needs. ' +
  'Driver tools are free, add no plan or charge, and you can stop assisting anytime if the driver revokes access.';

export async function enableDriverTools(): Promise<boolean> {
  try {
    const { error } = await (supabase as any).rpc('activate_my_driver_workspace');
    return !error;
  } catch {
    return false;
  }
}

export async function acceptAssistantInviteByToken(token: string): Promise<{ driverToolsEnabled: boolean }> {
  const { error } = await (supabase as any).rpc('accept_assistant_invite', { _token: token });
  if (error) throw error;
  return { driverToolsEnabled: await enableDriverTools() };
}

export async function acceptPendingAssistantInvite(id: string): Promise<{ driverToolsEnabled: boolean }> {
  const { error } = await (supabase as any).rpc('accept_my_pending_assistant_invite', { _id: id });
  if (error) throw error;
  return { driverToolsEnabled: await enableDriverTools() };
}
