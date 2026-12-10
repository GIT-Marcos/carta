import { supabase } from '@/lib/supabase';
import { updatePassword, authErrorMessage, signOut } from '@/lib/auth';
import { clearPendingAuth, hasPendingAuth } from '@/lib/pending-auth';
import { wirePasswordToggle } from '@/lib/form';
import { createIcon, alert } from '@carta/ui/icons';

export function mountInviteAcceptance(): void {
	const inviteForm = document.getElementById('invite-form') as HTMLFormElement;
	const inviteEmail = document.getElementById('invite-email') as HTMLSpanElement;
	const inviteError = document.getElementById('invite-error') as HTMLDivElement;
	const passwordInput = document.getElementById('password') as HTMLInputElement;
	const passwordToggle = document.getElementById('password-toggle') as HTMLButtonElement;
	const confirmationInput = document.getElementById('confirmation') as HTMLInputElement;
	const confirmationToggle = document.getElementById('confirmation-toggle') as HTMLButtonElement;
	const confirmationError = document.getElementById('confirmation-error') as HTMLParagraphElement;
	const inviteSubmit = document.getElementById('invite-submit') as HTMLButtonElement;
	const inviteCancel = document.getElementById('invite-cancel') as HTMLButtonElement;
	const invalidLink = document.getElementById('invalid-link') as HTMLElement;

	wirePasswordToggle(passwordInput, passwordToggle);
	wirePasswordToggle(confirmationInput, confirmationToggle);

	inviteError.querySelector('.message__icon')?.append(createIcon(alert));

	function setMessage(el: HTMLElement, message: string): void {
		const text = el.querySelector('.message__text') ?? el;
		text.textContent = message;
		el.hidden = false;
	}

	function clearConfirmationError(): void {
		confirmationError.hidden = true;
		confirmationError.textContent = '';
		confirmationInput.removeAttribute('aria-invalid');
	}

	passwordInput.addEventListener('input', clearConfirmationError);
	confirmationInput.addEventListener('input', clearConfirmationError);

	let inviteReady = false;

	function showForm(email: string | null): void {
		inviteReady = true;
		inviteEmail.textContent = email ?? '';
		invalidLink.hidden = true;
		inviteForm.hidden = false;
	}

	function showInvalid(): void {
		inviteForm.hidden = true;
		invalidLink.hidden = false;
	}

	supabase.auth.onAuthStateChange((event, session) => {
		if (event === 'SIGNED_IN' && session && hasPendingAuth('invite')) {
			showForm(session.user.email ?? null);
		}
	});

	let submitting = false;

	inviteForm.addEventListener('submit', async (event) => {
		event.preventDefault();
		if (submitting) return;

		inviteError.hidden = true;
		clearConfirmationError();

		const password = passwordInput.value;
		const confirmation = confirmationInput.value;

		if (password !== confirmation) {
			confirmationError.textContent = 'Las contraseñas no coinciden.';
			confirmationError.hidden = false;
			confirmationInput.setAttribute('aria-invalid', 'true');
			confirmationInput.focus();
			return;
		}

		submitting = true;
		inviteSubmit.disabled = true;
		inviteSubmit.setAttribute('aria-busy', 'true');
		inviteSubmit.textContent = 'Guardando…';

		try {
			await updatePassword(password);
			clearPendingAuth('invite');
			window.location.assign('/');
		} catch (err) {
			setMessage(inviteError, authErrorMessage(err));
		} finally {
			submitting = false;
			inviteSubmit.disabled = false;
			inviteSubmit.removeAttribute('aria-busy');
			inviteSubmit.textContent = 'Crear contraseña';
		}
	});

	let cancelling = false;

	inviteCancel.addEventListener('click', async () => {
		if (cancelling) return;
		cancelling = true;
		inviteCancel.disabled = true;
		clearPendingAuth('invite');
		try {
			await signOut();
		} catch (err) {
			console.warn('[admin:auth:invite-cancel-sign-out]', err);
		}
		window.location.assign('/login');
	});

	async function init(): Promise<void> {
		const { data } = await supabase.auth.getSession();
		if (inviteReady) return;
		if (data.session) {
			if (hasPendingAuth('invite')) {
				showForm(data.session.user.email ?? null);
			} else {
				window.location.assign('/');
			}
			return;
		}
		clearPendingAuth('invite');
		showInvalid();
	}

	void init();
}
