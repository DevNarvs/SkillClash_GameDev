/**
 * Generic object pool to minimize garbage collection during gameplay.
 * Pre-allocates objects and recycles them instead of creating/destroying.
 */
export class ObjectPool<T> {
  private available: T[] = [];
  private active: Set<T> = new Set();
  private readonly createFn: () => T;
  private readonly resetFn: (obj: T) => void;

  constructor(
    createFn: () => T,
    resetFn: (obj: T) => void,
    initialSize: number
  ) {
    this.createFn = createFn;
    this.resetFn = resetFn;

    // Pre-allocate objects into the available pool
    for (let i = 0; i < initialSize; i++) {
      this.available.push(this.createFn());
    }
  }

  /**
   * Retrieve an object from the pool. If the pool is empty, a new object
   * is created (the pool grows dynamically to handle demand spikes).
   */
  get(): T {
    let obj: T;

    if (this.available.length > 0) {
      obj = this.available.pop()!;
    } else {
      obj = this.createFn();
    }

    this.active.add(obj);
    return obj;
  }

  /**
   * Return an object to the pool. The resetFn is called to restore the
   * object to a clean state before it is made available again.
   */
  release(obj: T): void {
    if (!this.active.has(obj)) {
      return;
    }

    this.active.delete(obj);
    this.resetFn(obj);
    this.available.push(obj);
  }

  /**
   * Release every active object back into the pool at once.
   * Useful for round resets or scene transitions.
   */
  releaseAll(): void {
    this.active.forEach((obj) => {
      this.resetFn(obj);
      this.available.push(obj);
    });
    this.active.clear();
  }

  /** Number of objects currently in use. */
  getActiveCount(): number {
    return this.active.size;
  }

  /** Number of objects sitting idle in the pool. */
  getAvailableCount(): number {
    return this.available.length;
  }

  /** Total number of objects managed (active + available). */
  getTotalCount(): number {
    return this.active.size + this.available.length;
  }
}
