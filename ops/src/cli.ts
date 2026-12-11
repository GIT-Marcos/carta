import { Command } from 'commander';
import { addMember } from './commands/add-member.js';
import { backupCmd } from './commands/backup.js';
import { deleteBusinessCmd } from './commands/delete-business.js';
import { gcImagesCmd } from './commands/gc-images.js';
import { list } from './commands/list.js';
import { provision } from './commands/provision.js';
import { removeMember } from './commands/remove-member.js';
import { resendInvite } from './commands/resend-invite.js';
import { resetPassword } from './commands/reset-password.js';
import { resumePanel } from './commands/resume-panel.js';
import { setPanelAccessCmd } from './commands/set-panel-access.js';
import { suspendPanel } from './commands/suspend-panel.js';
import { updateBusinessCmd } from './commands/update-business.js';
import { error } from './lib/logger.js';

type Action = (opts: any) => Promise<void>;

function wrap(action: Action) {
  return async (opts: any): Promise<void> => {
    try {
      await action(opts);
    } catch (err) {
      error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    }
  };
}

const program = new Command();
program.name('ops').description('Gestión de negocios — operación del desarrollador').version('0.0.1');

program
  .command('provision')
  .description('Crea un negocio completo (business + usuario + membership). Idempotente.')
  .requiredOption('--slug <slug>', 'slug del negocio (minúsculas, números, guiones)')
  .requiredOption('--name <name>', 'nombre del negocio')
  .requiredOption('--email <email>', 'email del usuario administrador')
  .option('--password <password>', 'password inicial para un usuario nuevo; falla si el usuario ya existe (usá reset-password). Si se omite, un usuario nuevo recibe invitación por email')
  .option('--whatsapp <whatsapp>', 'WhatsApp en formato internacional (+5491122334455)')
  .option('--instagram <instagram>', 'handle de Instagram sin @')
  .action(wrap(provision));

program
  .command('add-member')
  .description('Agrega un miembro a un negocio existente. Idempotente.')
  .requiredOption('--slug <slug>', 'slug del negocio')
  .requiredOption('--email <email>', 'email del miembro')
  .option('--password <password>', 'password inicial para un usuario nuevo; falla si el usuario ya existe (usá reset-password). Si se omite, un usuario nuevo recibe invitación por email')
  .action(wrap(addMember));

program
  .command('resend-invite')
  .description('Reenvía la invitación a un usuario no confirmado (consume el rate limit de Supabase).')
  .requiredOption('--email <email>', 'email del usuario')
  .action(wrap(resendInvite));

program
  .command('remove-member')
  .description('Quita el acceso de un miembro a un negocio (no borra la cuenta Auth).')
  .requiredOption('--slug <slug>', 'slug del negocio')
  .requiredOption('--email <email>', 'email del miembro')
  .action(wrap(removeMember));

program
  .command('update-business')
  .description('Actualiza datos del negocio (name, whatsapp, instagram, site-url). Nunca toca el slug.')
  .requiredOption('--slug <slug>', 'slug del negocio')
  .option('--name <name>', 'nuevo nombre')
  .option('--whatsapp <whatsapp>', 'WhatsApp en formato internacional')
  .option('--instagram <instagram>', 'handle de Instagram sin @')
  .option('--site-url <url>', 'URL pública del sitio del negocio (https://dominio)')
  .action(wrap(updateBusinessCmd));

program
  .command('delete-business')
  .description('Elimina un negocio, sus datos y sus usuarios Auth (si no pertenecen a otro negocio). Irreversible.')
  .requiredOption('--slug <slug>', 'slug del negocio')
  .option('--yes', 'confirmación obligatoria')
  .action(wrap(deleteBusinessCmd));

program
  .command('list')
  .description('Lista negocios y sus miembros desde la base.')
  .option('--slug <slug>', 'filtrar por negocio')
  .option('--panel-due', 'muestra solo los negocios con cobro del panel vencido o que vence hoy, ordenados por vencimiento')
  .option('--pending-invites', 'lista solo usuarios invitados que aún no confirmaron el email (incompatible con --panel-due)')
  .action(wrap(list));

program
  .command('reset-password')
  .description('Genera una nueva password para un usuario y la muestra una sola vez.')
  .requiredOption('--email <email>', 'email del usuario')
  .action(wrap(resetPassword));

program
  .command('gc-images')
  .description('Lista (dry-run) las imágenes huérfanas del bucket (≥ 48 h sin referencia); con --yes las borra.')
  .option('--yes', 'borra las imágenes huérfanas listadas')
  .action(wrap(gcImagesCmd));

program
  .command('set-panel-access')
  .description('Fija la fecha de próximo cobro del acceso al panel y lo (re)habilita.')
  .requiredOption('--slug <slug>', 'slug del negocio')
  .option('--until <fecha>', 'fecha de próximo cobro (YYYY-MM-DD)')
  .option('--months <n>', 'alternativa a --until: meses desde hoy')
  .option('--force', 'permite plazos menores al mínimo de 6 meses')
  .action(wrap(setPanelAccessCmd));

program
  .command('suspend-panel')
  .description('Suspende el acceso al panel del negocio (manual; el sitio público sigue igual).')
  .requiredOption('--slug <slug>', 'slug del negocio')
  .action(wrap(suspendPanel));

program
  .command('resume-panel')
  .description('Rehabilita el acceso al panel del negocio.')
  .requiredOption('--slug <slug>', 'slug del negocio')
  .action(wrap(resumePanel));

program
  .command('backup')
  .description('Respalda los datos de public y los usuarios/membresías de Auth en una carpeta (data-only + users.json + manifest.json).')
  .requiredOption('--out <dir>', 'carpeta destino (recomendado: absoluta y fuera del repo)')
  .action(wrap(backupCmd));

program.parseAsync().catch((err: unknown) => {
  error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});