import * as T from 'three';

export function createToyPlane() {
  const root = new T.Group();
  root.name = 'toy-plane';
  const body = new T.Mesh(
    new T.CapsuleGeometry(.23, 1.25, 4, 10),
    new T.MeshLambertMaterial({ color: '#d75b3f' })
  );
  body.rotation.x = Math.PI / 2;
  body.position.y = .18;
  const wingMaterial = new T.MeshLambertMaterial({ color: '#f3d37a', side: T.DoubleSide });
  const wings = new T.Mesh(new T.BoxGeometry(2.25, .08, .52), wingMaterial);
  wings.position.set(0, .16, .03);
  const tail = new T.Mesh(new T.BoxGeometry(1.05, .06, .32), wingMaterial);
  tail.position.set(0, .18, -.8);
  const fin = new T.Mesh(new T.ConeGeometry(.26, .62, 3), new T.MeshLambertMaterial({ color: '#4d7b66' }));
  fin.rotation.x = Math.PI;
  fin.position.set(0, .4, -.78);
  const propeller = new T.Group();
  propeller.name = 'propeller';
  propeller.position.set(0, .18, .88);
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
  root.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  root.userData = { confidence: 'illustrative' };
  return root;
}
