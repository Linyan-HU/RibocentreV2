# Published detail HTML contains a frozen copy of the old header/footer.
# Reuse each original article verbatim inside the shared layout at build time.
# Source records, figures, molecular data and citations are never rewritten.
module RibocentrePresentation
  class LegacyDetails < Jekyll::Generator
    safe true
    priority :low
    def generate(site)
      site.static_files.dup.each do |file|
        next unless file.relative_path.match?(%r{\A/?docs/[^/]+\.html\z})
        source = File.read(file.path)
        article = source[/<article\b.*?<\/article>/m]
        next unless article
        title = source[/<title>(.*?)<\/title>/m, 1]
        article = article.gsub('{{ site.url }}', '').gsub('{{ site.baseurl }}', site.baseurl.to_s)
        # Prevent slow external EBI MolStar CSS/JS from blocking HTML parsing of downstream
        # sections (e.g. Catalytic mechanism and References) and footer rendering.
        article = article.gsub(
          'https://www.ebi.ac.uk/pdbe/pdb-component-library/css/pdbe-molstar-3.0.0.css',
          "#{site.baseurl}/css/mol/pdbe-molstar-3.0.0.css"
        )
        if article.include?('pdbe-molstar-plugin-3.0.0.js')
          loader = %(<script>(function(){if(window.__rcMolstarQueue)return;var q=window.__rcMolstarQueue=[];window.__rcOnMolstar=function(fn){if(window.PDBeMolstarPlugin){fn();}else{q.push(fn);}};var s=document.createElement('script');s.src='https://www.ebi.ac.uk/pdbe/pdb-component-library/js/pdbe-molstar-plugin-3.0.0.js';s.async=true;s.onload=function(){while(q.length){try{q.shift()();}catch(e){}}};document.head.appendChild(s);})();</script>)
          article = article.gsub(
            %r{<script\b[^>]*src=["']https://www\.ebi\.ac\.uk/pdbe/pdb-component-library/js/pdbe-molstar-plugin-3\.0\.0\.js["'][^>]*>\s*</script>}i,
            loader
          )
          article = article.gsub(
            %r{<script\b[^>]*>((?:(?!</script>).)*?new\s+PDBeMolstarPlugin\s*\(\)(?:(?!</script>).)*?)</script>}mi
          ) do
            body = Regexp.last_match(1).gsub(/\bvar\s+viewerInstance\b/, 'window.viewerInstance')
            "<script>window.__rcOnMolstar(function(){#{body}});</script>"
          end
          article = article.gsub(
            /viewerInstance\.canvas\.setBgColor/,
            'if(window.viewerInstance&&viewerInstance.canvas)viewerInstance.canvas.setBgColor'
          )
        end
        page = Jekyll::PageWithoutAFile.new(site, site.source, 'docs', File.basename(file.path))
        page.content = "{% raw %}#{article}{% endraw %}"
        page.data = {'layout' => 'default', 'title' => title, 'sitemap' => false}
        site.pages << page
        site.static_files.delete(file)
      end
    end
  end

  # Prefer identical local assets/routes when they exist so preview clicks remain local.
  def self.localize(item)
    site = item.site
    return unless item.output_ext == '.html'
    routes = site.pages.map(&:url) + site.posts.docs.map(&:url)
    item.output = item.output.gsub(%r{https?://(?:www\.)?ribocentre\.org(/[^\s"'<>]*)}) do |url|
      path = Regexp.last_match(1)
      clean = path.split(/[?#]/).first
      local = File.file?(File.join(site.source, clean.sub(%r{\A/}, ''))) || routes.include?(clean) || routes.include?(clean + '/')
      local ? site.baseurl.to_s + path : url
    end
  end
end
Jekyll::Hooks.register [:pages, :documents], :post_render do |item|
  RibocentrePresentation.localize(item)
end
