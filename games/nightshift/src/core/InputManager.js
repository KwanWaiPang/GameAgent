export class InputManager {
    keys = new Set();
    cameraCycleQueued = false;
    pauseQueued = false;
    restartQueued = false;
    confirmQueued = false;
    constructor() {
        window.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('keyup', this.onKeyUp);
        window.addEventListener('blur', this.onBlur);
    }
    onKeyDown = (e) => {
        const code = e.code;
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey)
            return;
        if (e.target instanceof HTMLInputElement && code !== 'Escape')
            return;
        if ((code === 'Enter' || code === 'Space') && e.target instanceof HTMLButtonElement &&
            e.target.closest('.active.overlay, .active.modal-backdrop'))
            return;
        if (code === 'Space' ||
            code === 'ArrowUp' ||
            code === 'ArrowDown' ||
            code === 'ArrowLeft' ||
            code === 'ArrowRight') {
            e.preventDefault();
        }
        if (!this.keys.has(code)) {
            if (code === 'KeyR')
                this.restartQueued = true;
            if (code === 'KeyC')
                this.cameraCycleQueued = true;
            if (code === 'Escape')
                this.pauseQueued = true;
            if (code === 'Enter')
                this.confirmQueued = true;
        }
        this.keys.add(code);
    };
    onKeyUp = (e) => {
        this.keys.delete(e.code);
    };
    onBlur = () => {
        this.keys.clear();
    };
    getVehicleInput() {
        const throttle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
        const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
        const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
        const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
        const handbrake = this.keys.has('Space');
        const nitro = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
        return {
            throttle,
            brake,
            steer: right - left, // -1 = Left (A), +1 = Right (D)
            handbrake,
            nitro,
        };
    }
    consumeCameraToggle() {
        const v = this.cameraCycleQueued;
        this.cameraCycleQueued = false;
        return v;
    }
    consumePauseToggle() {
        const v = this.pauseQueued;
        this.pauseQueued = false;
        return v;
    }
    consumeRestart() {
        const v = this.restartQueued;
        this.restartQueued = false;
        return v;
    }
    consumeConfirm() {
        const v = this.confirmQueued;
        this.confirmQueued = false;
        return v;
    }
    isKeyPressed(code) {
        return this.keys.has(code);
    }
    dispose() {
        window.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('keyup', this.onKeyUp);
        window.removeEventListener('blur', this.onBlur);
    }
}
