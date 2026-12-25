<?php

namespace App\Http\Controllers;

use App\Models\ClientWebsite;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\View\View;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ClientWebsiteController extends Controller
{
    public function index(Request $request): View
    {
        $status = $request->string('status')->toString();
        $search = $request->string('search')->toString();

        $clients = ClientWebsite::withCount(['contents', 'aiGenerations'])
            ->when($status, fn ($q) => $q->where('status', $status))
            ->when($search, function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('client_name', 'like', "%{$search}%")
                        ->orWhere('website_name', 'like', "%{$search}%")
                        ->orWhere('domain', 'like', "%{$search}%")
                        ->orWhere('industry', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('is_featured')
            ->latest('updated_at')
            ->paginate(9)
            ->withQueryString();

        $statusCounts = [
            'all' => ClientWebsite::count(),
            'live' => ClientWebsite::where('status', 'live')->count(),
            'in_progress' => ClientWebsite::where('status', 'in_progress')->count(),
            'review' => ClientWebsite::where('status', 'review')->count(),
            'planning' => ClientWebsite::where('status', 'planning')->count(),
            'maintenance' => ClientWebsite::where('status', 'maintenance')->count(),
        ];

        return view('clients.index', compact('clients', 'status', 'search', 'statusCounts'));
    }

    public function create(): View
    {
        $client = new ClientWebsite([
            'status' => 'planning',
            'industry' => 'SaaS & Technology',
            'tech_stack' => 'Laravel 10 + AI Studio',
            'brand_tone' => 'Executive & Modern',
        ]);

        return view('clients.create', compact('client'));
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'client_name' => ['required', 'string', 'min:2', 'max:140'],
            'website_name' => ['required', 'string', 'min:2', 'max:160'],
            'slug' => ['nullable', 'string', 'max:160', 'regex:/^[a-z0-9-]+$/', Rule::unique('client_websites', 'slug')],
            'domain' => ['nullable', 'string', 'max:160'],
            'client_email' => ['nullable', 'email', 'max:160'],
            'industry' => ['required', 'string', 'max:80'],
            'status' => ['required', Rule::in(array_keys(ClientWebsite::STATUSES))],
            'tech_stack' => ['nullable', 'string', 'max:120'],
            'brand_tone' => ['nullable', 'string', 'max:80'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'is_featured' => ['nullable', 'boolean'],
        ]);

        $data['slug'] = ! empty($data['slug'])
            ? ClientWebsite::generateUniqueSlug($data['slug'])
            : ClientWebsite::generateUniqueSlug($data['website_name']);
        $data['is_featured'] = $request->boolean('is_featured');
        if ($data['status'] === 'live') {
            $data['launched_at'] = now();
        }

        $client = ClientWebsite::create($data);

        return redirect()
            ->route('clients.show', $client)
            ->with('success', "Client website “{$client->website_name}” added to your portfolio.");
    }

    public function show(ClientWebsite $client): View
    {
        $client->load(['contents.category', 'aiGenerations']);

        return view('clients.show', compact('client'));
    }

    public function edit(ClientWebsite $client): View
    {
        return view('clients.edit', compact('client'));
    }

    public function update(Request $request, ClientWebsite $client): RedirectResponse
    {
        $data = $request->validate([
            'client_name' => ['required', 'string', 'min:2', 'max:140'],
            'website_name' => ['required', 'string', 'min:2', 'max:160'],
            'slug' => [
                'nullable',
                'string',
                'max:160',
                'regex:/^[a-z0-9-]+$/',
                Rule::unique('client_websites', 'slug')->ignore($client->id),
            ],
            'domain' => ['nullable', 'string', 'max:160'],
            'client_email' => ['nullable', 'email', 'max:160'],
            'industry' => ['required', 'string', 'max:80'],
            'status' => ['required', Rule::in(array_keys(ClientWebsite::STATUSES))],
            'tech_stack' => ['nullable', 'string', 'max:120'],
            'brand_tone' => ['nullable', 'string', 'max:80'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'is_featured' => ['nullable', 'boolean'],
        ]);

        $data['slug'] = ! empty($data['slug'])
            ? ClientWebsite::generateUniqueSlug($data['slug'], $client->id)
            : ClientWebsite::generateUniqueSlug($data['website_name'], $client->id);
        $data['is_featured'] = $request->boolean('is_featured');
        if ($data['status'] === 'live' && ! $client->launched_at) {
            $data['launched_at'] = now();
        }

        $client->update($data);

        return redirect()
            ->route('clients.show', $client)
            ->with('success', "Client website “{$client->website_name}” updated.");
    }

    public function destroy(ClientWebsite $client): RedirectResponse
    {
        $name = $client->website_name;
        $client->delete();

        $previous = url()->previous();
        if (str_contains($previous, '/dashboard')) {
            return redirect()
                ->route('dashboard')
                ->with('success', "Website “{$name}” deleted.");
        }

        return redirect()
            ->route('clients.index')
            ->with('success', "Client website “{$name}” deleted.");
    }

    public function preview(ClientWebsite $client): Response
    {
        $html = $client->has_ai_site
            ? $client->generated_html
            : $this->buildFallbackHtml($client);

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
        ]);
    }

    public function download(ClientWebsite $client): BinaryFileResponse
    {
        $html = $client->has_ai_site
            ? $client->generated_html
            : $this->buildFallbackHtml($client);

        $tmpZip = tempnam(sys_get_temp_dir(), 'drishti_site_') . '.zip';
        $zip = new \ZipArchive();
        if ($zip->open($tmpZip, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
            abort(500, 'Unable to create ZIP archive for website export.');
        }

        $zip->addFromString('index.html', $html);
        $zip->addFromString('site-metadata.json', json_encode([
            'website_name' => $client->website_name,
            'client_name' => $client->client_name,
            'slug' => $client->slug,
            'domain' => $client->domain,
            'industry' => $client->industry,
            'status' => $client->status,
            'tech_stack' => $client->tech_stack,
            'brand_tone' => $client->brand_tone,
            'notes' => $client->notes,
            'exported_by' => 'Drishti Website Maker',
            'exported_at' => now()->toIso8601String(),
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
        $zip->addFromString('README.txt', implode("\r\n", [
            "Drishti — Website Package Export",
            "================================",
            "Website: {$client->website_name}",
            "Client: {$client->client_name}",
            "Industry: {$client->industry}",
            "Domain: " . ($client->domain ?: 'Not assigned'),
            "",
            "How to use:",
            "1. Extract this ZIP archive.",
            "2. Open index.html in any modern browser to preview locally.",
            "3. Upload index.html to any static host, Laragon www folder, Netlify, or Vercel.",
        ]));
        $zip->close();

        return response()->download($tmpZip, $client->slug . '-website.zip', [
            'Content-Type' => 'application/zip',
        ])->deleteFileAfterSend(true);
    }

    protected function buildFallbackHtml(ClientWebsite $client): string
    {
        $title = e($client->website_name);
        $brand = e($client->client_name);
        $industry = e($client->industry);
        $notes = e($client->notes ?: 'Managed via Drishti Web Platform.');

        return "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1.0\"><title>{$title}</title><style>body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#090e1a;color:#f8fafc;display:grid;place-items:center;min-height:100vh;padding:24px}.card{max-width:680px;background:#11192a;border:1px solid rgba(148,163,184,.2);border-radius:20px;padding:40px;box-shadow:0 24px 60px rgba(0,0,0,.5)}.tag{display:inline-block;padding:6px 12px;border-radius:999px;background:rgba(79,70,229,.2);color:#a5b4fc;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em}h1{font-size:2.2rem;margin:16px 0 8px}p{color:#cbd5e1;line-height:1.7}</style></head><body><div class=\"card\"><span class=\"tag\">{$industry}</span><h1>{$title}</h1><p><strong>Client:</strong> {$brand}</p><p>{$notes}</p></div></body></html>";
    }
}
