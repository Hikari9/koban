import java.io.*; import java.util.*; import java.util.jar.*; import org.objectweb.asm.*;
/** Rewrites android.jar so its stub methods return harmless defaults instead of throwing "Stub!". */
public class Defaults {
    public static void main(String[] a) throws Exception {
        try (JarFile in = new JarFile(a[0]); JarOutputStream out = new JarOutputStream(new FileOutputStream(a[1]))) {
            for (JarEntry e : Collections.list(in.entries())) {
                if (!e.getName().endsWith(".class") || !(e.getName().startsWith("android/"))) continue;
                ClassReader r = new ClassReader(in.getInputStream(e)); final ClassWriter w = new ClassWriter(ClassWriter.COMPUTE_MAXS);
                final boolean itf = (r.getAccess() & Opcodes.ACC_INTERFACE) != 0; final String me = r.getClassName(), sup = r.getSuperName();
                r.accept(new ClassVisitor(Opcodes.ASM9, w) {
                    public void visit(int v, int acc, String n, String s, String sn, String[] i) { super.visit(v, itf ? acc : acc & ~Opcodes.ACC_ABSTRACT & ~Opcodes.ACC_FINAL, n, s, sn, i); }
                    public MethodVisitor visitMethod(int acc, String n, String d, String s, String[] x) {
                        if (itf || n.equals("<clinit>")) return super.visitMethod(acc, n, d, s, x);
                        final MethodVisitor m = super.visitMethod(acc & ~Opcodes.ACC_ABSTRACT & ~Opcodes.ACC_NATIVE & ~Opcodes.ACC_FINAL, n, d, s, x);
                        if (n.equals("<init>")) return new MethodVisitor(Opcodes.ASM9) { boolean done;
                            public void visitMethodInsn(int o, String ow, String nm, String ds, boolean i) { if (!done && o == Opcodes.INVOKESPECIAL && (ow.equals(sup) || ow.equals(me)) && nm.equals("<init>")) {
                                done = true; m.visitCode(); m.visitVarInsn(Opcodes.ALOAD, 0); for (Type t : Type.getArgumentTypes(ds)) push(m, t); m.visitMethodInsn(o, ow, nm, ds, false); m.visitInsn(Opcodes.RETURN); m.visitMaxs(0, 0); m.visitEnd(); } } };
                        Type t = Type.getReturnType(d); m.visitCode();
                        if (t.getSort() == Type.OBJECT && t.getInternalName().equals(me) && (acc & Opcodes.ACC_STATIC) == 0) m.visitVarInsn(Opcodes.ALOAD, 0);
                        else if (t.getSort() == Type.OBJECT && t.getInternalName().startsWith("android/")) { m.visitLdcInsn(t); m.visitMethodInsn(Opcodes.INVOKESTATIC, "stub/Make", "of", "(Ljava/lang/Class;)Ljava/lang/Object;", false); m.visitTypeInsn(Opcodes.CHECKCAST, t.getInternalName()); }
                        else push(m, t);
                        m.visitInsn(t.getOpcode(Opcodes.IRETURN)); m.visitMaxs(0, 0); m.visitEnd(); return null;
                    }
                }, ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
                out.putNextEntry(new JarEntry(e.getName())); out.write(w.toByteArray());
            }
        }
    }
    static void push(MethodVisitor m, Type t) { switch (t.getSort()) { case Type.VOID: break; case Type.LONG: m.visitInsn(Opcodes.LCONST_0); break; case Type.FLOAT: m.visitInsn(Opcodes.FCONST_0); break; case Type.DOUBLE: m.visitInsn(Opcodes.DCONST_0); break; case Type.OBJECT: case Type.ARRAY: m.visitInsn(Opcodes.ACONST_NULL); break; default: m.visitInsn(Opcodes.ICONST_0); } }
}
