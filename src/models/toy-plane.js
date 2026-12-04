import * as T from 'three';

const styles = {
  classic: {
    body: '#d75b3f',
    wings: '#f3d37a',
    fin: '#4d7b66',
    wingSpan: 2.25,
    tailSpan: 1.05,
    bodyLength: 1.25
  },
  sunbird: {
    body: '#e6a83f',
    wings: '#4e8f8b',
    fin: '#f4ead2',
    wingSpan: 2.65,
    tailSpan: 1.12,
    bodyLength: 1.08,
    highWing: true
  },
  biplane: {
    body: '#5f7e64',
    wings: '#d98b55',
    fin: '#eee2bd',
    wingSpan: 2.1,
    tailSpan: .96,
    bodyLength: 1.15,
    doubleWing: true
  }
};

export const planeVariants = Object.freeze(Object.keys(styles));

export function createToyPlane(variant = 'classic') {
  const style = styles[variant];
  if (!style) throw new Error('Mẫu máy bay không hợp lệ.');
  const root = new T.Group();
  root.name = 'toy-plane';
  const body = new T.Mesh(
    new T.CapsuleGeometry(.23, style.bodyLength, 4, 10),
    new T.MeshLambertMaterial({ color: style.body })
  );
  body.rotation.x = Math.PI / 2;
  body.position.y = .18;
  const wingMaterial = new T.MeshLambertMaterial({ color: style.wings, side: T.DoubleSide });
  const wings = new T.Mesh(new T.BoxGeometry(style.wingSpan, .08, .52), wingMaterial);
  wings.position.set(0, style.highWing ? .58 : .16, .03);
  const tail = new T.Mesh(new T.BoxGeometry(style.tailSpan, .06, .32), wingMaterial);
  tail.position.set(0, .18, -.8);
  const fin = new T.Mesh(new T.ConeGeometry(.26, .62, 3), new T.MeshLambertMaterial({ color: style.fin }));
  fin.rotation.x = Math.PI;
  fin.position.set(0, .4, -.78);
  const propeller = new T.Group();
  propeller.name = 'propeller';
  propeller.position.set(0, .18, style.bodyLength / 2 + .27);
  const blade = new T.Mesh(
    new T.BoxGeometry(1.05, .055, .055),
    new T.MeshLambertMaterial({ color: '#f6ead0' })
  );
  const hub = new T.Mesh(
    new T.CylinderGeometry(.09, .09, .12, 10).rotateX(Math.PI / 2),
    new T.MeshLambertMaterial({ color: '#4b554f' })
  );
  propeller.add(blade, hub);
  root.add(body, wings, tail, fin, propeller);
  if (style.highWing) {
    for (const side of [-1, 1]) {
      const strut = new T.Mesh(
        new T.CylinderGeometry(.022, .022, .44, 6),
        new T.MeshLambertMaterial({ color: '#715746' })
      );
      strut.position.set(side * .55, .38, .03);
      root.add(strut);
    }
  }
  if (style.doubleWing) {
    const lowerWing = new T.Mesh(new T.BoxGeometry(style.wingSpan * .94, .065, .46), wingMaterial);
    lowerWing.position.set(0, -.09, .06);
    root.add(lowerWing);
    for (const side of [-1, 1]) {
      for (const z of [-.12, .2]) {
        const strut = new T.Mesh(
          new T.CylinderGeometry(.022, .022, .38, 6),
          new T.MeshLambertMaterial({ color: '#5d5041' })
        );
        strut.position.set(side * .78, .03, z);
        root.add(strut);
      }
    }
  }
  root.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  root.userData = { confidence: 'illustrative', planeVariant: variant };
  return root;
}
