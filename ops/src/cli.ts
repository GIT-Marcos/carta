import { Command } from 'commander';
import { addMember } from './commands/add-member.js';
import { deleteBusinessCmd } from './commands/delete-business.js';
import { list } from './commands/list.js';
import { provision } from './commands/provision.js';
import { removeMember } from './commands/remove-member.js';
import { resetPassword } from './commands/reset-password.js';
import { resumePanel } from './commands/resume-panel.js';
import { setPanelAccessCmd } from './commands/set-panel-access.js';
import { setupNotifyCmd } from './commands/setup-notify.js';
import { setupVaultCmd } from './commands/setup-vault.js';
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
program.name('ops').description('Gestión de negocios (tenants) — operación del desarrollador').version('0.0.1');

program
  .command('provision')
  .description('Crea un negocio completo (business + usuario + membership). Idempotente.')
  .requiredOption('--slug <slug>', 'slug del negocio (minúsculas, números, guiones)')
  .requiredOption('--name <name>', 'nombre del negocio')
  .requiredOption('--email <email>', 'email del usuario administrador')
  .option('--password <password>', 'password inicial (si se omite, se envía invitación por email)')
  .option('--whatsapp <whatsapp>', 'WhatsApp en formato internacional (+5491122334455)')
  .option('--instagram <instagram>', 'handle de Instagram sin @')
  .action(wrap(provision));

program
  .command('add-member')
  .description('Agrega un miembro a un negocio existente. Idempotente.')
  .requiredOption('--slug <slug>', 'slug del negocio')
  .requiredOption('--email <email>', 'email del miembro')
  .option('--password <password>', 'password inicial (si se omite, se envía invitación por email)')
  .action(wrap(addMember));

program
  .command('remove-member')
  .description('Quita el acceso de un miembro a un negocio (no borra la cuenta Auth).')
  .requiredOption('--slug <slug>', 'slug del negocio')
  .requiredOption('--email <email>', 'email del miembro')
  .action(wrap(removeMember));

program
  .command('update-business')
  .description('Actualiza datos del negocio (name, whatsapp, instagram). Nunca toca el slug.')
  .requiredOption('--slug <slug>', 'slug del negocio')
  .option('--name <name>', 'nuevo nombre')
  .option('--whatsapp <whatsapp>', 'WhatsApp en formato internacional')
  .option('--instagram <instagram>', 'handle de Instagram sin @')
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
  .action(wrap(list));

program
  .command('reset-password')
  .description('Genera una nueva password para un usuario y la muestra una sola vez.')
  .requiredOption('--email <email>', 'email del usuario')
  .action(wrap(resetPassword));

program
  .command('setup-vault')
  .description('Crea/actualiza los secrets de Vault del GC de imágenes (requiere migración aplicada)')
  .option('--url <url>', 'Override de la URL (por defecto: .env)')
  .option('--secret-key <key>', 'Override de la secret key (por defecto: .env; solo uso puntual)')
  .action(wrap(setupVaultCmd));

program
  .command('set-panel-access')
  .description('Fija la fecha de próximo cobro del acceso al panel y lo (re)habilita. Resetea el recordatorio.')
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
  .command('setup-notify')
  .description('Configura los secrets de Vault del aviso de cobro (Maileroo).')
  .requiredOption('--email <email>', 'email del operador que recibe el aviso')
  .requiredOption('--maileroo-key <key>', 'sending key de Maileroo')
  .requiredOption('--from <email>', 'remitente sobre el dominio provisto por Maileroo')
  .action(wrap(setupNotifyCmd));

program.parseAsync().catch((err: unknown) => {
  error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});