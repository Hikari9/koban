package android.content.pm;
public class Signature { final byte[] b; public Signature(byte[] b) { this.b = b; } public boolean equals(Object o) { return o instanceof Signature && java.util.Arrays.equals(b, ((Signature) o).b); } public int hashCode() { return java.util.Arrays.hashCode(b); } }
