import { Plugin, type TAbstractFile, type TFile } from "obsidian";
import { PinboardView, VIEW_TYPE_PINBOARD } from "./pinboard-view.svelte";
import { PinboardStore } from "./pinboard-store";

export default class PinboardPlugin extends Plugin {
  private pinboardStore!: PinboardStore;

  async onload(): Promise<void> {
    this.pinboardStore = new PinboardStore(this.app);

    this.registerView(VIEW_TYPE_PINBOARD, (leaf) => new PinboardView(leaf));

    this.addCommand({
      id: "open-pinboard",
      name: "Open Pinboard view for current file",
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file) return false;
        if (checking) return true;
        this.openPinboardView(file);
      },
    });

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (!file.path.endsWith(".md")) return;
        menu.addItem((item) => {
          item
            .setTitle("Open in Pinboard")
            .setIcon("git-fork")
            .onClick(() => this.openPinboardView(file as TFile));
        });
      }),
    );

    // Rename sidecar when the markdown file is renamed
    this.registerEvent(
      this.app.vault.on("rename", (file: TAbstractFile, oldPath: string) => {
        if (oldPath.endsWith(".md")) {
          this.pinboardStore.renameSidecar(oldPath, file.path);
        }
      }),
    );

    // Delete sidecar when the markdown file is deleted
    this.registerEvent(
      this.app.vault.on("delete", (file: TAbstractFile) => {
        if (file.path.endsWith(".md")) {
          this.pinboardStore.deleteSidecar(file.path);
        }
      }),
    );
  }

  async onunload(): Promise<void> {
    // Intentionally not detaching leaves — allows hot-reload to preserve
    // open Pinboard panes across plugin reloads.
  }

  private async openPinboardView(file: TFile): Promise<void> {
    const leaf = this.app.workspace.getLeaf("split");
    await leaf.setViewState({
      type: VIEW_TYPE_PINBOARD,
      state: { filePath: file.path },
    });
    this.app.workspace.revealLeaf(leaf);
  }
}
