import { Plugin, type TAbstractFile, type TFile } from "obsidian";
import { GraphsView, VIEW_TYPE_GRAPHS } from "./graphs-view.svelte";
import { GraphStore } from "./graph-store";

export default class GraphsPlugin extends Plugin {
  private graphStore!: GraphStore;

  async onload(): Promise<void> {
    this.graphStore = new GraphStore(this.app);

    this.registerView(VIEW_TYPE_GRAPHS, (leaf) => new GraphsView(leaf));

    this.addCommand({
      id: "open-graphs",
      name: "Open Graphs view for current file",
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file) return false;
        if (checking) return true;
        this.openGraphsView(file);
      },
    });

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (!file.path.endsWith(".md")) return;
        menu.addItem((item) => {
          item
            .setTitle("Open in Graphs")
            .setIcon("git-fork")
            .onClick(() => this.openGraphsView(file as TFile));
        });
      }),
    );

    // Rename sidecar when the markdown file is renamed
    this.registerEvent(
      this.app.vault.on("rename", (file: TAbstractFile, oldPath: string) => {
        if (oldPath.endsWith(".md")) {
          this.graphStore.renameSidecar(oldPath, file.path);
        }
      }),
    );

    // Delete sidecar when the markdown file is deleted
    this.registerEvent(
      this.app.vault.on("delete", (file: TAbstractFile) => {
        if (file.path.endsWith(".md")) {
          this.graphStore.deleteSidecar(file.path);
        }
      }),
    );
  }

  async onunload(): Promise<void> {
    // Intentionally not detaching leaves — allows hot-reload to preserve
    // open Graphs panes across plugin reloads.
  }

  private async openGraphsView(file: TFile): Promise<void> {
    const leaf = this.app.workspace.getLeaf("split");
    await leaf.setViewState({
      type: VIEW_TYPE_GRAPHS,
      state: { filePath: file.path },
    });
    this.app.workspace.revealLeaf(leaf);
  }
}
