import { updateBoundElements } from "./binding";
import { getCommonBoundingBox } from "./bounds";
import { getFrameChildren } from "./frameChildren";
import { getSelectedElementsByGroup } from "./groups";

import { getNonDeletedElements } from "./sceneElements";
import { isFrameLikeElement } from "./typeChecks";

import type { RenderEnvironment } from "./renderEnvironment";
import type { Scene } from "./Scene";

import type { BoundingBox } from "./bounds";
import type { ExcalidrawElement, NonDeletedExcalidrawElement } from "./types";
import type { ElementsState } from "./types";

export interface Alignment {
  position: "start" | "center" | "end";
  axis: "x" | "y";
}

export const alignElements = (
  selectedElements: NonDeletedExcalidrawElement[],
  alignment: Alignment,
  scene: Scene,
  appState: Readonly<
    Pick<ElementsState, "selectedGroupIds" | "editingGroupId">
  >,
  /** measures the labels of the bound arrows the alignment moves */
  renderEnvironment?: RenderEnvironment,
): NonDeletedExcalidrawElement[] => {
  const selectedFrameIds = new Set(
    selectedElements.filter(isFrameLikeElement).map((frame) => frame.id),
  );
  // an element whose frame is selected as well moves together with that frame
  const alignableElements = selectedElements.filter(
    (element) => !element.frameId || !selectedFrameIds.has(element.frameId),
  );

  const groups = getSelectedElementsByGroup(
    alignableElements,
    scene.getNonDeletedElementsMap(),
    appState,
  ).map(getNonDeletedElements); // Nothing to align on deleted elements
  const selectionBoundingBox = getCommonBoundingBox(alignableElements);

  return groups.flatMap((group) => {
    const translation = calculateTranslation(
      group,
      selectionBoundingBox,
      alignment,
    );

    // aligning a frame carries the elements inside it along, like dragging it
    const frameChildren = group
      .filter(isFrameLikeElement)
      .flatMap((frame) =>
        getFrameChildren(scene.getNonDeletedElementsMap(), frame.id),
      ) as NonDeletedExcalidrawElement[];
    const elementsToMove = [...group, ...frameChildren];

    return elementsToMove.map((element) => {
      // update element
      const updatedEle = scene.mutateElement(element, {
        x: element.x + translation.x,
        y: element.y + translation.y,
      });

      // update bound elements
      updateBoundElements(element, scene, {
        simultaneouslyUpdated: elementsToMove,
        renderEnvironment,
      });
      return updatedEle;
    });
  });
};

const calculateTranslation = (
  group: readonly ExcalidrawElement[],
  selectionBoundingBox: BoundingBox,
  { axis, position }: Alignment,
): { x: number; y: number } => {
  const groupBoundingBox = getCommonBoundingBox(group);

  const [min, max]: ["minX" | "minY", "maxX" | "maxY"] =
    axis === "x" ? ["minX", "maxX"] : ["minY", "maxY"];

  const noTranslation = { x: 0, y: 0 };
  if (position === "start") {
    return {
      ...noTranslation,
      [axis]: selectionBoundingBox[min] - groupBoundingBox[min],
    };
  } else if (position === "end") {
    return {
      ...noTranslation,
      [axis]: selectionBoundingBox[max] - groupBoundingBox[max],
    };
  } // else if (position === "center") {
  return {
    ...noTranslation,
    [axis]:
      (selectionBoundingBox[min] + selectionBoundingBox[max]) / 2 -
      (groupBoundingBox[min] + groupBoundingBox[max]) / 2,
  };
};
