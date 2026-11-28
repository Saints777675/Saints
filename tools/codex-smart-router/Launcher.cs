using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;

class Launcher {
    // Windows CommandLineToArgvW quoting, including trailing backslashes.
    static string Quote(string value) {
        var result = new StringBuilder("\"");
        int slashes = 0;
        foreach (char c in value) {
            if (c == '\\') { slashes++; continue; }
            if (c == '"') result.Append('\\', slashes * 2 + 1);
            else result.Append('\\', slashes);
            slashes = 0;
            result.Append(c);
        }
        return result.Append('\\', slashes * 2).Append('"').ToString();
    }
    static int Main(string[] args) {
        var root = AppDomain.CurrentDomain.BaseDirectory;
        var python = File.ReadAllText(Path.Combine(root,"python.path")).Trim();
        var script = Path.Combine(root,"scripts","router.py");
        var info = new ProcessStartInfo(python, "-B -E -s " + Quote(script) + " " + String.Join(" ", args.Select(Quote)));
        info.UseShellExecute = false;
        using (var process = Process.Start(info)) { process.WaitForExit(); return process.ExitCode; }
    }
}
