import { supabase } from '@/lib/supabase';
import {
  deleteImageObject,
  getPublicImageUrl,
  ImageError,
  optimizeEntityImage,
  uploadEntityImage,
  type ImageEntity,
} from '@/lib/images';
import { createIcon, image, trash, upload } from '@carta/ui/icons';

const TABLE_BY_ENTITY: Record<ImageEntity, string> = {
  product: 'products',
  business: 'businesses',
};

const COLUMN_BY_ENTITY: Record<ImageEntity, string> = {
  product: 'image_path',
  business: 'logo_path',
};

export class ImageField extends HTMLElement {
  private entity!: ImageEntity;
  private entityId = 0;
  private businessId = 0;
  private imagePath: string | null = null;
  private name = '';
  private statusEl: HTMLElement | null = null;
  private previewEl: HTMLImageElement | null = null;
  private busy = false;

  private toggleControls(disabled: boolean): void {
    this.querySelectorAll<HTMLInputElement | HTMLButtonElement>('.editor__file, .editor__actions button')
      .forEach((control) => (control.disabled = disabled));
  }

  static get observedAttributes(): string[] {
    return ['entity', 'entity-id', 'business-id', 'image-path', 'name'];
  }

  connectedCallback(): void {
    this.entity = this.getAttribute('entity') as ImageEntity;
    this.entityId = Number(this.getAttribute('entity-id'));
    this.businessId = Number(this.getAttribute('business-id'));
    this.imagePath = this.getAttribute('image-path');
    this.name = this.getAttribute('name') ?? '';
    this.render();
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === 'image-path') {
      this.imagePath = newValue;
      this.render();
    }
  }

  private render(): void {
    this.innerHTML = '';

    const editor = document.createElement('div');
    editor.className = 'editor';

    this.previewEl = document.createElement('img');
    this.previewEl.className = 'editor__preview';
    if (this.imagePath) {
      this.previewEl.src = getPublicImageUrl(this.imagePath);
      this.previewEl.alt = this.name;
    } else {
      this.previewEl.hidden = true;
    }
    editor.append(this.previewEl);

    if (!this.imagePath) {
      const placeholder = document.createElement('div');
      placeholder.className = 'editor__placeholder';
      placeholder.setAttribute('aria-hidden', 'true');
      const placeholderLabel = document.createElement('span');
      placeholderLabel.textContent = 'Sin imagen';
      placeholder.append(createIcon(image, { size: '32' }), placeholderLabel);
      editor.append(placeholder);
    }

    const actions = document.createElement('div');
    actions.className = 'editor__actions';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/jpeg,image/png,image/webp';
    fileInput.className = 'editor__file';
    fileInput.setAttribute('aria-label', this.name ? `Imagen de ${this.name}` : 'Imagen');
    // El host <image-field> no es focusable: el hint que labeledBlock le
    // asocia se replica en el control de archivo, que es el foco real.
    const describedBy = this.getAttribute('aria-describedby');
    if (describedBy) fileInput.setAttribute('aria-describedby', describedBy);
    fileInput.disabled = this.busy;
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (file) void this.upload(file);
      fileInput.value = '';
    });

    const uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.className = 'btn btn--primary';
    const uploadLabel = document.createElement('span');
    uploadLabel.textContent = this.imagePath ? 'Reemplazar' : 'Subir imagen';
    uploadBtn.append(createIcon(upload), uploadLabel);
    uploadBtn.disabled = this.busy;
    uploadBtn.addEventListener('click', () => fileInput.click());

    actions.append(fileInput, uploadBtn);

    if (this.imagePath) {
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn btn--danger';
      const removeLabel = document.createElement('span');
      removeLabel.textContent = 'Quitar';
      removeBtn.append(createIcon(trash), removeLabel);
      removeBtn.disabled = this.busy;
      removeBtn.addEventListener('click', () => void this.removeImage());
      actions.append(removeBtn);
    }

    editor.append(actions);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'editor__status';
    this.statusEl.setAttribute('role', 'status');
    editor.append(this.statusEl);

    this.append(editor);
  }

  private setStatus(message: string, isError = false): void {
    if (!this.statusEl) return;
    this.statusEl.setAttribute('role', isError ? 'alert' : 'status');
    this.statusEl.textContent = message;
  }

  private async updateDatabase(path: string | null) {
    const table = TABLE_BY_ENTITY[this.entity];
    const column = COLUMN_BY_ENTITY[this.entity];
    let query = supabase.from(table).update({ [column]: path });
    if (this.entity === 'business') {
      query = query.eq('id', this.entityId);
    } else {
      query = query.eq('id', this.entityId).eq('business_id', this.businessId);
    }
    return query;
  }

  private async upload(file: File): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.toggleControls(true);
    this.setStatus('Subiendo...');
    try {
      const optimized = await optimizeEntityImage(this.entity, file);
      const newPath = await uploadEntityImage(this.entity, this.businessId, optimized);

      const { error } = await this.updateDatabase(newPath);
      if (error) {
        try {
          await deleteImageObject(newPath);
        } catch (cleanupError) {
          console.error(
            '[admin:image-cleanup]',
            cleanupError instanceof ImageError ? (cleanupError.cause ?? cleanupError) : cleanupError,
          );
        }
        throw new ImageError('No se pudo guardar la imagen. Reintentá.', error);
      }

      const oldPath = this.imagePath;
      this.imagePath = newPath;
      this.setAttribute('image-path', newPath);

      if (oldPath) {
        try {
          await deleteImageObject(oldPath);
          this.setStatus('Imagen actualizada.');
        } catch (cleanupError) {
          console.error(
            '[admin:image-cleanup]',
            cleanupError instanceof ImageError ? (cleanupError.cause ?? cleanupError) : cleanupError,
          );
          this.setStatus('Imagen actualizada; la anterior se limpiará automáticamente.');
        }
      } else {
        this.setStatus('Imagen subida.');
      }
    } catch (err) {
      const original = err instanceof ImageError ? err.cause : err;
      console.error('[admin:image-upload]', original ?? err);
      this.setStatus(err instanceof ImageError ? err.message : 'Error inesperado.', true);
    }
    this.busy = false;
    this.toggleControls(false);
  }

  private async removeImage(): Promise<void> {
    const current = this.imagePath;
    if (!current) return;
    if (this.busy) return;
    this.busy = true;
    this.toggleControls(true);
    this.setStatus('Quitando...');

    try {
      const { error } = await this.updateDatabase(null);
      if (error) throw error;
    } catch (error) {
      console.error('[admin:image-remove]', error);
      this.setStatus('No se pudo quitar la imagen. Reintentá.', true);
      this.busy = false;
      this.toggleControls(false);
      return;
    }

    this.imagePath = null;
    this.removeAttribute('image-path');

    try {
      await deleteImageObject(current);
      this.setStatus('Imagen quitada.');
    } catch (cleanupError) {
      console.error(
        '[admin:image-cleanup]',
        cleanupError instanceof ImageError ? (cleanupError.cause ?? cleanupError) : cleanupError,
      );
      this.setStatus('Imagen quitada; el archivo se limpiará automáticamente.');
    }
    this.busy = false;
    this.toggleControls(false);
  }
}

customElements.define('image-field', ImageField);