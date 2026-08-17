<?php
/**
 * Billnivo multi-Markdown file installer.
 *
 * Scans a source directory for all *.md files, then creates/updates every
 * "File: path" + fenced code block found across those Markdown files.
 *
 * Usage:
 *   php create_billnivo_files_multi_md.php [markdown-root] [project-root]
 *
 * Examples:
 *   php create_billnivo_files_multi_md.php . .
 *   php create_billnivo_files_multi_md.php /var/www/specs /var/www/billnivo
 */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "Run this script from CLI.\n");
    exit(1);
}

$markdownRootArg = $argv[1] ?? getcwd();
$projectRootArg  = $argv[2] ?? getcwd();

$markdownRoot = realpath($markdownRootArg);
$projectRoot  = realpath($projectRootArg);

if ($markdownRoot === false || !is_dir($markdownRoot)) {
    fwrite(STDERR, "Markdown root does not exist: {$markdownRootArg}\n");
    exit(1);
}

if ($projectRoot === false || !is_dir($projectRoot)) {
    fwrite(STDERR, "Project root does not exist: {$projectRootArg}\n");
    exit(1);
}

/*
|--------------------------------------------------------------------------
| Find all Markdown files in root
|--------------------------------------------------------------------------
|
| If your 12 Markdown files are directly in the root folder, this is enough.
|
*/
$markdownFiles = glob($markdownRoot . DIRECTORY_SEPARATOR . '*.md') ?: [];

sort($markdownFiles, SORT_NATURAL | SORT_FLAG_CASE);

if (!$markdownFiles) {
    fwrite(STDERR, "No .md files found in: {$markdownRoot}\n");
    exit(1);
}

echo "Markdown files found: " . count($markdownFiles) . PHP_EOL;

foreach ($markdownFiles as $index => $file) {
    echo sprintf(
        "  %02d. %s%s",
        $index + 1,
        basename($file),
        PHP_EOL
    );
}

echo PHP_EOL;

/*
|--------------------------------------------------------------------------
| Parse pattern
|--------------------------------------------------------------------------
|
| Expected format:
|
| File: src/example/file.ts
|
| ```ts
| code...
| ```
|
*/
$pattern = '/^[ \t]*File:\s*`?([^`\r\n]+?)`?[ \t]*\R+\s*```[a-zA-Z0-9_+\-]*\R(.*?)\R```/ms';

$totalCreated = 0;
$totalUpdated = 0;
$totalSkipped = 0;
$totalFailed  = 0;
$totalBlocks  = 0;

$processedTargets = [];

foreach ($markdownFiles as $markdownFile) {
    echo "============================================================" . PHP_EOL;
    echo "Processing: " . basename($markdownFile) . PHP_EOL;
    echo "============================================================" . PHP_EOL;

    $markdown = file_get_contents($markdownFile);

    if ($markdown === false) {
        fwrite(STDERR, "[FAIL] Unable to read: {$markdownFile}\n");
        $totalFailed++;
        continue;
    }

    if (!preg_match_all($pattern, $markdown, $matches, PREG_SET_ORDER)) {
        echo "[INFO] No File/code blocks found." . PHP_EOL . PHP_EOL;
        continue;
    }

    echo "Code blocks found: " . count($matches) . PHP_EOL;

    foreach ($matches as $match) {
        $totalBlocks++;

        $relativePath = trim($match[1]);
        $code = $match[2];

        // Normalize Windows/Unix separators.
        $relativePath = str_replace('\\', '/', $relativePath);
        $relativePath = ltrim($relativePath, '/');

        $parts = array_values(
            array_filter(
                explode('/', $relativePath),
                static fn(string $part): bool => $part !== ''
            )
        );

        // Prevent path traversal outside project root.
        if (
            $relativePath === '' ||
            in_array('..', $parts, true) ||
            str_contains($relativePath, "\0")
        ) {
            fwrite(STDERR, "[SKIP] Unsafe path: {$relativePath}\n");
            $totalSkipped++;
            continue;
        }

        $normalizedRelativePath = implode('/', $parts);

        /*
         * If two Markdown files contain the same target path,
         * the later Markdown file updates the file.
         *
         * We display where the previous definition came from.
         */
        if (isset($processedTargets[$normalizedRelativePath])) {
            echo "[DUPLICATE] {$normalizedRelativePath}" . PHP_EOL;
            echo "            Previous: {$processedTargets[$normalizedRelativePath]}" . PHP_EOL;
            echo "            Current : " . basename($markdownFile) . PHP_EOL;
        }

        $processedTargets[$normalizedRelativePath] = basename($markdownFile);

        $target = $projectRoot
            . DIRECTORY_SEPARATOR
            . implode(DIRECTORY_SEPARATOR, $parts);

        $directory = dirname($target);

        if (
            !is_dir($directory) &&
            !mkdir($directory, 0775, true) &&
            !is_dir($directory)
        ) {
            fwrite(STDERR, "[FAIL] Cannot create directory: {$directory}\n");
            $totalFailed++;
            continue;
        }

        $alreadyExists = is_file($target);

        // Keep exactly one newline at end of generated file.
        $code = rtrim($code, "\r\n") . PHP_EOL;

        $bytes = file_put_contents($target, $code, LOCK_EX);

        if ($bytes === false) {
            fwrite(STDERR, "[FAIL] Cannot write: {$normalizedRelativePath}\n");
            $totalFailed++;
            continue;
        }

        if ($alreadyExists) {
            $totalUpdated++;
            echo "[UPDATED] {$normalizedRelativePath} ({$bytes} bytes)" . PHP_EOL;
        } else {
            $totalCreated++;
            echo "[CREATED] {$normalizedRelativePath} ({$bytes} bytes)" . PHP_EOL;
        }
    }

    echo PHP_EOL;
}

echo "============================================================" . PHP_EOL;
echo "FINAL RESULT" . PHP_EOL;
echo "============================================================" . PHP_EOL;
echo "Markdown files : " . count($markdownFiles) . PHP_EOL;
echo "Code blocks    : {$totalBlocks}" . PHP_EOL;
echo "Created        : {$totalCreated}" . PHP_EOL;
echo "Updated        : {$totalUpdated}" . PHP_EOL;
echo "Skipped        : {$totalSkipped}" . PHP_EOL;
echo "Failed         : {$totalFailed}" . PHP_EOL;
echo "Unique targets : " . count($processedTargets) . PHP_EOL;

exit($totalFailed > 0 ? 2 : 0);
